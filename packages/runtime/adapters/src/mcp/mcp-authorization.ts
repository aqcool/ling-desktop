import {
  ClientCredentialsProvider,
  computeScopeUnion,
  type AuthProvider,
  type OAuthClientProvider,
} from "@modelcontextprotocol/client";
import type {
  McpServerConfig,
  McpServerStatus,
  OfficialMcpAuthFailureReason,
  OfficialMcpTrustedOriginRegistry,
} from "@ling/contracts";
import { type McpServerFailureKind } from "@ling/shared";
import {
  createSharedLingCredentialStore,
  type SharedLingCredentialStore,
} from "../auth/shared-credentials.js";
import { createMcpTransportFetch } from "./network.js";
import { loadCredentialPair } from "./oauth-credentials.js";
import { type InteractiveAuthorizationTrigger } from "./oauth-errors.js";
import {
  MCP_OAUTH_AUTHORIZATION_TRANSACTION_TTL_MS,
  runMcpInteractiveAuthorization,
  type McpInteractiveAuthorizationOutcome,
} from "./oauth-interactive.js";
import { createMcpOAuthTokenProvider } from "./oauth-provider.js";
import { createCredentialKeyPrefix, type McpOAuthRuntimeOptions } from "./oauth.js";
import {
  createOfficialMcpAuthFetch,
  OfficialMcpAuthError,
  type OfficialMcpServerResponseInfo,
} from "./official-auth.js";
import { McpTimeoutError } from "./timeout.js";
import { McpState } from "./mcp-state.js";
import {
  MAX_TRACKED_SERVER_REQUEST_IDS,
  type OfficialMcpAuthMetaPayload,
  isOfficialAuthConfig,
  type McpClient,
  isSupportedElicitationMode,
  type AuthorizationCodeOAuthConfig,
  type McpTransport,
  sanitizeMcpStdioStderr,
  MCP_STDIO_ERROR_MESSAGE_MAX_CHARS,
  connectionErrorCode,
  getStdioTransportPid,
  resolveAuthorizationCodeOAuthConfig,
  createOAuthAuthorizationStatus,
  createBoundedTextBuffer,
  MCP_STDIO_STDERR_LOG_MAX_CHARS,
} from "./mcp-shared.js";
import {
  createStatus,
  closeClientAndTransport,
  isCurrentConnection,
  updateCurrentRecordStatus,
} from "./mcp-lifecycle.js";

/** 授权链接发布时结束等待；只登记 waiter，不取消授权或共享连接。 */
export function watchAuthorizationLink(
  mcpState: McpState,
  name: string,
): { published: Promise<void>; dispose(): void } {
  const published = Promise.withResolvers<void>();
  const waiters = mcpState.authorizationWaiters.get(name) ?? new Set<() => void>();
  mcpState.authorizationWaiters.set(name, waiters);
  waiters.add(published.resolve);
  return {
    published: published.promise,
    dispose: () => {
      waiters.delete(published.resolve);
      if (waiters.size === 0 && mcpState.authorizationWaiters.get(name) === waiters) {
        mcpState.authorizationWaiters.delete(name);
      }
    },
  };
}

/** 连接期诊断按 server 保存；tool call request id 继续按 span 隔离。 */
export function rememberServerResponse(
  mcpState: McpState,
  serverName: string,
  response: OfficialMcpServerResponseInfo,
): void {
  if (
    !response.spanId &&
    response.rpcMethod !== "tools/call" &&
    mcpState.records.get(serverName)?.status.status === "connecting"
  ) {
    if (response.failureKind) {
      mcpState.connectionDiagnosticByServer.set(serverName, {
        failureKind: response.failureKind,
        ...(response.serverRequestId ? { serverRequestId: response.serverRequestId } : {}),
      });
    }
    return;
  }
  if (!response.spanId) return;
  if (!response.serverRequestId) return;
  // 401 重试会对同一 span 产生两条响应，后写覆盖——留下的是最终那次，正是要报的那个。
  mcpState.serverRequestIdBySpan.set(response.spanId, response.serverRequestId);
  while (mcpState.serverRequestIdBySpan.size > MAX_TRACKED_SERVER_REQUEST_IDS) {
    const oldest = mcpState.serverRequestIdBySpan.keys().next();
    if (oldest.done) break;
    mcpState.serverRequestIdBySpan.delete(oldest.value);
  }
}

/** 取出并清除该 span 的 request id。取不到返回 undefined，不做任何兜底猜测。 */
export function takeServerRequestId(
  mcpState: McpState,
  spanId: string | undefined,
): string | undefined {
  if (!spanId) return undefined;
  const requestId = mcpState.serverRequestIdBySpan.get(spanId);
  if (requestId !== undefined) mcpState.serverRequestIdBySpan.delete(spanId);
  return requestId;
}

/**
 * 解析 stdio 官方 MCP 本次出站协议消息的身份头。
 * 返回 undefined 表示"不是官方 stdio server"——此时 `_meta` 里绝不能出现该键，否则等于把
 * 身份头广播给任意第三方插件。
 */
export async function resolveOfficialStdioAuthMeta(
  mcpState: McpState,
  serverName: string,
  config: McpServerConfig,
  signal: AbortSignal | undefined,
): Promise<OfficialMcpAuthMetaPayload | undefined> {
  if (config.type !== "stdio" || !isOfficialAuthConfig(config) || !config.official) {
    return undefined;
  }
  const official = config.official;
  const authHeadersPort = mcpState.officialMcpAuth?.authHeadersPort;
  const trustedOrigins = mcpState.officialMcpAuth?.trustedOrigins;
  const resolveLingApiOrigin = mcpState.officialMcpAuth?.resolveLingApiOrigin;
  const logBase = {
    event: "mcp.official_auth.stdio_meta",
    mcpKey: official.mcpKey,
    mcpServerName: serverName,
    module: "adapters.mcp",
  };
  const fail = (reason: OfficialMcpAuthFailureReason): OfficialMcpAuthMetaPayload => {
    // 刻意不写 lastOfficialAuthKind：那个 map 只被 failConnection 读取，用来给**连接失败**
    // 打分类标签。stdio 的身份头缺失不会让连接失败，写进去会一直留着，等到该 server 之后
    // 因为别的原因（子进程死掉等）真正断连时被当成断连原因记进日志，属误导。
    // 本路径的可观测性由下面这条自己的 event + 下发给插件的 reason 承担。
    mcpState.logger?.warn("Official MCP stdio auth headers unavailable", {
      ...logBase,
      reason,
      status: "failed",
    });
    return { ok: false, reason };
  };

  // standalone CLI 没有 host auth port。不静默省略该键：插件区分不了"宿主不支持"与
  // "宿主支持但我没登录"，只有显式 reason 才能给出正确的用户提示。
  if (!authHeadersPort || !trustedOrigins || !resolveLingApiOrigin) {
    return fail("official_auth_unavailable");
  }

  // stdio 没有 url，origin 由宿主给出而非插件声明。isTrusted 在此退化为恒真断言，但仍要调用：
  // 它同时校验 https、拒绝带 username/password 的 URL，并让 dev loopback 开关继续生效。
  //
  // 这两步原来裸调用。origin 解析依赖 settings / 运行时环境，isTrusted 是
  // 注入的实现，两者都可能抛。异常裸冒泡会绕过整个失败分类：插件收不到 `{ok:false, reason}`，
  // 而 reason 是跨 adapter / host / UI 的契约（决定提示文案与是否重试）。因此统一映射为
  // official_auth_unavailable——宿主侧解析不出可信 origin，对插件而言就是"官方鉴权不可用"。
  // 错误文本只进日志，绝不参与流程判断。
  let targetOrigin: string;
  let trust: Awaited<ReturnType<OfficialMcpTrustedOriginRegistry["isTrusted"]>>;
  try {
    targetOrigin = resolveLingApiOrigin();
    trust = await trustedOrigins.isTrusted({
      mcpKey: official.mcpKey,
      origin: targetOrigin,
      pluginId: official.pluginId,
    });
  } catch (error) {
    mcpState.logger?.warn("Official MCP stdio origin resolution failed", {
      ...logBase,
      error: error instanceof Error ? error.message : String(error),
      errorName: error instanceof Error ? error.name : "unknown",
      pluginId: official.pluginId,
    });
    return fail("official_auth_unavailable");
  }
  if (!trust.trusted) {
    mcpState.logger?.warn("Official MCP stdio origin is not trusted", {
      ...logBase,
      detail: trust.detail ?? "unknown",
      pluginId: official.pluginId,
      targetOrigin,
    });
    return fail("official_mcp_origin_untrusted");
  }

  const resolved = await authHeadersPort.resolveHeaders({
    mcpKey: official.mcpKey,
    pluginId: official.pluginId,
    targetOrigin,
    ...(mcpState.officialMcpAuth?.workspaceIdentity
      ? { workspaceIdentity: mcpState.officialMcpAuth.workspaceIdentity }
      : {}),
    ...(mcpState.workingDirectory ? { workspacePath: mcpState.workingDirectory } : {}),
    ...(mcpState.workspaceKey ? { workspaceKey: mcpState.workspaceKey } : {}),
    ...(signal ? { signal } : {}),
  });
  if (!resolved.ok) return fail(resolved.reason);

  // 只记 header 名与套餐维度，绝不记 header 值——日志留存周期不受控。
  mcpState.logger?.debug("Official MCP stdio auth headers attached", {
    ...logBase,
    identityHeaderNames: Object.keys(resolved.headers)
      .map((name) => name.toLowerCase())
      .sort(),
    ...(resolved.headers["Bigmodel-Target-Type"]
      ? { identityTargetType: resolved.headers["Bigmodel-Target-Type"] }
      : {}),
    status: "completed",
  });
  return { ok: true, headers: resolved.headers };
}

/** server 主动 elicitation/create：归属到该 server 当前工具调用的会话，交给宿主提问端口。 */
export function installElicitationHandler(
  mcpState: McpState,
  client: McpClient,
  serverName: string,
): void {
  const port = mcpState.elicitation;
  const setRequestHandler = (client as unknown as { setRequestHandler?: unknown })
    .setRequestHandler;
  if (!port || typeof setRequestHandler !== "function") return;
  (
    client as unknown as {
      setRequestHandler(
        method: "elicitation/create",
        handler: (request: {
          params: { message: string; requestedSchema?: unknown };
        }) => Promise<unknown>,
      ): void;
    }
  ).setRequestHandler("elicitation/create", async (request) => {
    // 接受缺省 / "form" / 兼容接口的 "openai/form" / "openaiForm"；url 等其它模式 decline。
    const mode = (request.params as { mode?: unknown }).mode;
    if (!isSupportedElicitationMode(mode)) {
      mcpState.logger?.warn("MCP elicitation mode not supported, declining", {
        event: "mcp.elicitation.unsupported_mode",
        mcpServerName: serverName,
        mode: String(mode),
      });
      return { action: "decline" };
    }
    const trace = mcpState.activeCallTraces.get(serverName);
    const result = await port.requestElicitation({
      serverName,
      message: request.params.message,
      requestedSchema: request.params.requestedSchema,
      ...(trace ? { trace } : {}),
    });
    return result.action === "accept"
      ? { action: "accept", content: result.content ?? {} }
      : { action: result.action };
  });
}

/**
 * Phase 2：交互授权。
 *
 * 授权事务的寿命是 300 秒，与 caller 的等待预算（session 15 秒）无关；caller 侧的收口发生在
 * `connectServer` / `waitForSharedConnection`，本方法不感知 caller 预算。
 */
export async function runInteractiveOAuthAuthorization(
  mcpState: McpState,
  input: {
    config: Extract<McpServerConfig, { type: "http" | "sse" }>;
    generation: number;
    name: string;
    oauthConfig: AuthorizationCodeOAuthConfig;
    serverUrl: string;
    signal: AbortSignal;
    trigger: InteractiveAuthorizationTrigger;
  },
): Promise<McpInteractiveAuthorizationOutcome> {
  try {
    const oauthOptions = createAuthorizationCodeOAuthOptions(
      mcpState,
      input.config,
      input.name,
      input.generation,
    );
    const credentialStore = oauthOptions?.credentialStore ?? createSharedLingCredentialStore();
    const keyPrefix = createCredentialKeyPrefix(input.name, input.serverUrl, input.oauthConfig);
    // 403 step-up 的最终 scope 必须是 config ∪ token.scope ∪ challenge
    // 的并集。只带 challenge scope 重新授权时，授权服务器可能按新请求收回先前授予的 scope，
    // 下一个请求换个 challenge 又 403，形成重授权乒乓。token response 的 scope 允许缺失
    // （RFC 6749 §3.3），所以配置里声明过的 scope 必须显式并入，不能只看 token 回显。
    let requestedScope: string | undefined = input.oauthConfig.scope;
    if (input.trigger.requiredScope) {
      const currentPair = await loadCredentialPair(credentialStore, keyPrefix);
      requestedScope = computeScopeUnion(
        input.oauthConfig.scope,
        currentPair?.tokens?.scope,
        input.trigger.requiredScope,
      );
    }
    return await runMcpInteractiveAuthorization({
      adapterInstanceId: mcpState.adapterInstanceId,
      config: input.oauthConfig,
      credentialStore,
      fetchFn: createMcpTransportFetch({ env: mcpState.env, network: mcpState.network }),
      // 403 step-up：requiredScope 是当前 token scope 的严格超集时 refresh 无法扩权
      // （RFC 6749 §6），必须强制重新授权，否则新 scope 会被静默丢弃并再次 403。
      ...(input.trigger.reason === "insufficient_scope" ? { forceReauthorization: true } : {}),
      keyPrefix,
      logger: mcpState.logger,
      ...(oauthOptions?.onAuthorizationRequired
        ? { onAuthorizationRequired: oauthOptions.onAuthorizationRequired }
        : {}),
      ...(oauthOptions?.openAuthorizationUrl
        ? { openAuthorizationUrl: oauthOptions.openAuthorizationUrl }
        : {}),
      ...(requestedScope ? { requestedScope } : {}),
      ...(input.trigger.resourceMetadataUrl
        ? { resourceMetadataUrl: new URL(input.trigger.resourceMetadataUrl) }
        : {}),
      serverName: input.name,
      serverUrl: input.serverUrl,
      signal: input.signal,
      transactionTtlMs: MCP_OAUTH_AUTHORIZATION_TRANSACTION_TTL_MS,
    });
  } catch (error) {
    // 本方法的返回类型已经把编排失败建模为 outcome。过去 credential load、
    // authz lease 或 follower callback 的异常会裸 reject，绕过 failConnection，留下
    // status=connecting + rejected record.connecting，并让 connectConfiguredServers 整批失败。
    mcpState.logger?.warn("MCP OAuth authorization orchestration failed", {
      error: error instanceof Error ? error.message : String(error),
      errorName: error instanceof Error ? error.name : "unknown",
      event: "mcp.oauth.authorization.orchestration_failed",
      mcpServerName: input.name,
      status: "failed",
    });
    return { status: "failed", error };
  }
}

export async function failConnection(
  mcpState: McpState,
  input: {
    client?: McpClient;
    config: McpServerConfig;
    connectDurationMs?: number;
    error: unknown;
    failureKind?: McpServerFailureKind;
    generation: number;
    getRecentStderr?: () => string | undefined;
    listToolsDurationMs?: number;
    name: string;
    startedAt: number;
    transport?: McpTransport;
  },
): Promise<McpServerStatus> {
  const {
    client,
    config,
    connectDurationMs,
    error,
    failureKind: fallbackFailureKind,
    generation,
    getRecentStderr,
    listToolsDurationMs,
    name,
    startedAt,
    transport,
  } = input;
  const message = error instanceof Error ? error.message : String(error);
  // 官方 MCP 鉴权失败的稳定分类必须落进日志：failConnection 原先只记
  // error.message，而多数分类并不出现在 message 文本里（只有 auth-port 那条带上了），
  // 导致 official_mcp_origin_untrusted / official_auth_rejected 等在生产日志里 grep 不到。
  const officialAuthKind =
    (error instanceof OfficialMcpAuthError ? error.kind : undefined) ??
    mcpState.lastOfficialAuthKind.get(name);
  mcpState.lastOfficialAuthKind.delete(name);
  const responseDiagnostic = mcpState.connectionDiagnosticByServer.get(name);
  mcpState.connectionDiagnosticByServer.delete(name);
  const failureKind =
    (officialAuthKind === "official_mcp_origin_untrusted"
      ? "official_origin_untrusted"
      : undefined) ??
    responseDiagnostic?.failureKind ??
    // 修复原因：授权事务到期时 withTimeout 抛 McpTimeoutError，修复前这里先判为 connection_timeout，
    // 覆盖调用方传入的 oauth_authorization_failed：目录被清空，授权失败后的重连入口也不会触发。
    (error instanceof McpTimeoutError &&
    fallbackFailureKind !== "tool_list_failed" &&
    fallbackFailureKind !== "oauth_authorization_failed"
      ? "connection_timeout"
      : undefined) ??
    fallbackFailureKind ??
    "connection_failed";
  const displayMessage = responseDiagnostic?.serverRequestId
    ? `${message} - ${responseDiagnostic.serverRequestId}`
    : message;
  const recentStderr = getRecentStderr?.();
  // 子进程缺依赖等错误只写 stderr，SDK 通常只返回 Connection closed。
  // 把同一次连接的脱敏诊断带给设置页；只展示证据，不按错误文本改变失败分类或重试。
  const statusMessage =
    config.type === "stdio"
      ? [
          sanitizeMcpStdioStderr(displayMessage).slice(0, MCP_STDIO_ERROR_MESSAGE_MAX_CHARS),
          recentStderr,
        ]
          .filter(Boolean)
          .join("\n\n")
      : displayMessage;
  const status = createStatus(config, "failed", {
    error: statusMessage,
    errorCode: connectionErrorCode(error),
    failureKind,
    ...(responseDiagnostic?.serverRequestId
      ? { serverRequestId: responseDiagnostic.serverRequestId }
      : {}),
  });
  const mcpTransportPid = getStdioTransportPid(transport);
  await closeClientAndTransport(mcpState, name, client, transport);
  if (!isCurrentConnection(mcpState, name, generation)) {
    return mcpState.records.get(name)?.status ?? status;
  }
  const record = mcpState.records.get(name)!;
  record.client = undefined;
  record.transport = undefined;
  // 终态只由连接任务末尾提交一次；恢复的单次失败也不是 server 终态。
  mcpState.logger?.warn("MCP server connection failed", {
    ...mcpState.connectionContext,
    connectDurationMs,
    durationMs: Date.now() - startedAt,
    error: displayMessage,
    event: "mcp.server.failed",
    listToolsDurationMs,
    mcpServerName: name,
    ...(officialAuthKind ? { officialAuthKind } : {}),
    ...(mcpTransportPid != null ? { mcpTransportPid } : {}),
    status: "failed",
    ...(recentStderr ? { stderr: recentStderr } : {}),
    transport: config.type,
  });
  return status;
}

/**
 * 官方鉴权 MCP 的动态 fetch。返回 undefined 表示走普通 MCP 路径。
 *
 * trusted origin 依赖缺失时直接 fail closed。auth port 可以缺失：wrapper 仍校验 origin，
 * 各请求匿名降级并由服务端做权威判定。
 */
export function createOfficialAuthFetch(
  mcpState: McpState,
  config: McpServerConfig,
  serverName: string,
  generation: number,
): typeof globalThis.fetch | undefined {
  if (!isOfficialAuthConfig(config) || config.type !== "http" || !config.official) {
    return undefined;
  }
  const official = config.official;
  const authHeadersPort = mcpState.officialMcpAuth?.authHeadersPort;
  const trustedOrigins = mcpState.officialMcpAuth?.trustedOrigins;
  if (!trustedOrigins) {
    return (() => {
      throw new OfficialMcpAuthError(
        "official_auth_unavailable",
        `official MCP trusted origin registry is not available in this runtime: ${serverName}`,
      );
    }) as unknown as typeof globalThis.fetch;
  }
  return createOfficialMcpAuthFetch({
    baseFetch: createMcpTransportFetch({ env: mcpState.env, network: mcpState.network }),
    official,
    onAuthFailure: (kind) => mcpState.lastOfficialAuthKind.set(serverName, kind),
    onServerResponse: (response) => {
      if (isCurrentConnection(mcpState, serverName, generation)) {
        rememberServerResponse(mcpState, serverName, response);
      }
    },
    serverName,
    trustedOrigins,
    url: config.url,
    ...(authHeadersPort ? { authHeadersPort } : {}),
    ...(mcpState.logger ? { logger: mcpState.logger } : {}),
    ...(mcpState.officialMcpAuth?.workspaceIdentity
      ? { workspaceIdentity: mcpState.officialMcpAuth.workspaceIdentity }
      : {}),
    ...(mcpState.workingDirectory ? { workspacePath: mcpState.workingDirectory } : {}),
    ...(mcpState.workspaceKey ? { workspaceKey: mcpState.workspaceKey } : {}),
  });
}

/**
 * 运行期 auth provider。
 *
 * 过去这里对任何没有 Authorization header 的 HTTP/SSE MCP
 * 都创建一个完整 OAuth session——而 session 在返回前就 `listen(0)` 起了一个 callback server，
 * 即使凭据完全有效、根本不需要授权。同时完整 `OAuthClientProvider` 会让 401 走 SDK 的
 * `auth()`，绕过我们的 refresh 单飞锁。
 *
 * 现在 authorization_code 一律使用纯 AuthProvider：被动连接零 listener、零 discovery、零 DCR，
 * 交互授权只在 Phase 2 事务里发生。
 */
export function createOAuthClientProvider(
  mcpState: McpState,
  serverName: string,
  config: McpServerConfig,
): AuthProvider | OAuthClientProvider | undefined {
  if (config.type === "stdio") return undefined;
  // 官方鉴权与 OAuth 互斥：官方 MCP 的失败只能由 Ling 登录/套餐解决，
  // 交出任何 authProvider 都会让 401 误转成 MCP 授权流程。
  if (isOfficialAuthConfig(config)) return undefined;
  const authorizationCodeOAuthConfig = resolveAuthorizationCodeOAuthConfig(config);
  if (authorizationCodeOAuthConfig) {
    return createMcpOAuthTokenProvider({
      config: authorizationCodeOAuthConfig,
      credentialStore: resolveCredentialStore(mcpState),
      fetchFn: createMcpTransportFetch({ env: mcpState.env, network: mcpState.network }),
      keyPrefix: createCredentialKeyPrefix(serverName, config.url, authorizationCodeOAuthConfig),
      ...(mcpState.logger ? { logger: mcpState.logger } : {}),
      serverName,
      serverUrl: config.url,
    });
  }
  if (config.oauth?.type === "client_credentials") {
    return new ClientCredentialsProvider({
      clientId: config.oauth.clientId,
      clientName: config.oauth.clientName ?? `${mcpState.clientName}-${serverName}`,
      clientSecret: config.oauth.clientSecret,
      scope: config.oauth.scope,
    });
  }
  return undefined;
}

export function resolveCredentialStore(mcpState: McpState): SharedLingCredentialStore {
  mcpState.credentialStore ??=
    mcpState.mcpOAuth?.credentialStore ?? createSharedLingCredentialStore();
  return mcpState.credentialStore;
}

export function createAuthorizationCodeOAuthOptions(
  mcpState: McpState,
  config: McpServerConfig,
  serverName: string,
  generation: number,
  oauthAuthorizationTimeoutMs?: number,
): McpOAuthRuntimeOptions | undefined {
  if (config.type === "stdio") return mcpState.mcpOAuth;
  return {
    ...mcpState.mcpOAuth,
    authorizationTimeoutMs:
      oauthAuthorizationTimeoutMs ?? mcpState.mcpOAuth?.authorizationTimeoutMs,
    onAuthorizationRequired: async (context) => {
      updateCurrentRecordStatus(mcpState, serverName, generation, {
        authorization: createOAuthAuthorizationStatus(context),
        status: "connecting",
      });
      // 授权 pending 是启动等待的结束边界：只结束 waiter，不取消授权或共享连接。
      if (isCurrentConnection(mcpState, serverName, generation)) {
        for (const wake of mcpState.authorizationWaiters.get(serverName) ?? []) wake();
      }
      await mcpState.mcpOAuth?.onAuthorizationRequired?.(context);
    },
  };
}

export function attachStdioLogging(
  mcpState: McpState,
  name: string,
  transport: McpTransport,
): () => string | undefined {
  const stderrBuffer = createBoundedTextBuffer(MCP_STDIO_STDERR_LOG_MAX_CHARS);
  const stderr = (
    transport as {
      stderr?: { on(event: "data", handler: (chunk: Buffer) => void): void };
    }
  ).stderr;
  stderr?.on("data", (chunk) => {
    const text = chunk.toString("utf8");
    stderrBuffer.append(text);
    mcpState.logger?.debug("MCP stdio stderr", {
      event: "mcp.stdio.stderr",
      mcpServerName: name,
      stderr: sanitizeMcpStdioStderr(text).slice(0, MCP_STDIO_STDERR_LOG_MAX_CHARS),
    });
  });
  return () => {
    const text = stderrBuffer.read();
    if (!text) return undefined;
    // 生产日志里单独的 Connection closed 无法定位 stdio MCP 子进程退出原因。
    // 只在失败事件附带尾部 stderr，并先脱敏，避免把凭据或高频输出写入生产日志。
    return sanitizeMcpStdioStderr(text).slice(-MCP_STDIO_STDERR_LOG_MAX_CHARS);
  };
}
