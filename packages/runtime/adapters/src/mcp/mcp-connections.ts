import {
  Client,
  SdkError,
  SdkErrorCode,
  SdkHttpError,
  SseError,
  SSEClientTransport,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import type { McpConnectOptions, McpServerConfig, McpServerStatus } from "@ling/contracts";
import {
  OFFICIAL_MCP_AUTH_META_KEY,
  LING_OFFICIAL_MCP_AUTH_TYPE,
  type McpServerFailureKind,
} from "@ling/shared";
import { buildMcpAppsClientCapabilities } from "@ling/shared/mcp-apps";
import { resolve } from "node:path";
import { normalizeMcpToolDescriptor } from "./descriptor.js";
import { buildMcpStdioEnv, createMcpTransportFetch } from "./network.js";
import { applyMcpNodeFallbackEnv, type McpNodeFallback } from "./node-fallback.js";
import {
  classifyInteractiveAuthorizationTrigger,
  type InteractiveAuthorizationTrigger,
} from "./oauth-errors.js";
import { ProcessTreeStdioClientTransport } from "./stdio-transport.js";
import { classifyTransportError, countNetworkFailures } from "./transport-errors.js";
import { withTimeout } from "./timeout.js";
import { McpState } from "./mcp-state.js";
import {
  type StartConnectionMode,
  DEFAULT_MCP_TIMEOUT_MS,
  type McpServerRecord,
  MCP_RECOVERY_ATTEMPTS,
  waitForMcpRetry,
  MCP_RECOVERY_INITIAL_DELAY_MS,
  type McpClient,
  MCP_BUILTIN_RESTART_WINDOW_MS,
  MCP_BUILTIN_RESTART_LIMIT,
  resolveAuthorizationCodeOAuthConfig,
  type McpTransport,
  resolveVersionNegotiation,
  getStdioTransportExitInfo,
  isStdioTransportProcessAlive,
  getStdioTransportPid,
  formatVersionNegotiationMode,
  isProtocolNegotiationFailure,
  type AuthorizationCodeOAuthConfig,
  isOfficialAuthConfig,
} from "./mcp-shared.js";
import {
  createStatus,
  nextConnectionGeneration,
  notifySnapshot,
  closeRecord,
  isCurrentConnection,
  commitUnavailable,
  installNotificationHandlers,
  updateCurrentRecord,
  closeClientAndTransport,
  commitConnected,
  refreshTools,
} from "./mcp-lifecycle.js";
import {
  failConnection,
  attachStdioLogging,
  installElicitationHandler,
  runInteractiveOAuthAuthorization,
  resolveOfficialStdioAuthMeta,
  createOfficialAuthFetch,
  createOAuthClientProvider,
} from "./mcp-authorization.js";

export async function startConnection(
  mcpState: McpState,
  name: string,
  config: McpServerConfig,
  options: McpConnectOptions,
  mode: StartConnectionMode = {},
): Promise<McpServerStatus> {
  const { recovering = false, oauthTrigger, retainTools = false } = mode;
  // 修复原因：close() 等待旧连接关闭期间，修复前仍可登记新记录；close 随后清空记录，
  // 新连接完成时读不到记录而抛 TypeError。关闭后不再启动连接，也不登记记录。
  if (mcpState.closed) return createStatus(config, "disconnected");
  // 恢复、调用期授权与授权失败后的重连都保留已公告的目录，避免 pending 期间工具被误判为消失。
  const keepTools = recovering || oauthTrigger !== undefined || retainTools;
  // 配置变化、显式重连等非恢复连接重新开始计数。
  if (!recovering) mcpState.builtinRestarts.delete(name);
  const startedAt = Date.now();
  const timeoutMs = config.timeoutMs ?? DEFAULT_MCP_TIMEOUT_MS;
  const generation = nextConnectionGeneration(mcpState, name);
  mcpState.lastOfficialAuthKind.delete(name);
  mcpState.connectionDiagnosticByServer.delete(name);
  mcpState.logger?.info("MCP server connection started", {
    event: "mcp.server.connect.started",
    mcpServerName: name,
    status: "started",
    timeoutMs,
    transport: config.type,
  });
  const previous = mcpState.records.get(name);

  if (config.enabled === false) {
    const status = createStatus(config, "disabled");
    mcpState.records.set(name, { config, status, tools: [] });
    notifySnapshot(mcpState);
    await closeRecord(mcpState, name, previous);
    mcpState.logger?.info("MCP server connection skipped", {
      durationMs: Date.now() - startedAt,
      event: "mcp.server.connect.skipped",
      mcpServerName: name,
      status: "completed",
      transport: config.type,
    });
    return status;
  }

  const abortController = new AbortController();
  const connectingStatus = createStatus(config, "connecting");
  const record: McpServerRecord = {
    abortController,
    config,
    status: keepTools
      ? createStatus(config, "connecting", { toolCount: previous?.tools.length })
      : connectingStatus,
    tools: keepTools ? (previous?.tools ?? []) : [],
    toolsVersion: keepTools ? previous?.toolsVersion : undefined,
  };
  // 修复原因：过去先 await 关闭旧连接再登记新记录，这段间隙里 waitForServer 只能看到旧的
  // connected/failed 记录，会立即报告"已结束"。现在同步登记新的 connecting 记录，再关闭旧记录对象。
  mcpState.records.set(name, record);
  notifySnapshot(mcpState);
  const connecting = (async () => {
    if (previous) await closeRecord(mcpState, name, previous);
    let status = record.status;
    const attempts = recovering ? MCP_RECOVERY_ATTEMPTS : 1;
    for (let attempt = 0; attempt < attempts; attempt++) {
      if (attempt > 0)
        await waitForMcpRetry(
          MCP_RECOVERY_INITIAL_DELAY_MS * 2 ** (attempt - 1),
          abortController.signal,
        );
      if (abortController.signal.aborted || !isCurrentConnection(mcpState, name, generation))
        return mcpState.records.get(name)?.status ?? record.status;
      status = await openServerConnection(mcpState, {
        config,
        generation,
        name,
        interactive: !recovering,
        oauthAuthorizationTimeoutMs: options.oauthAuthorizationTimeoutMs,
        ...(attempt === 0 && oauthTrigger ? { oauthTrigger } : {}),
        abortController,
        timeoutMs,
        workingDirectory: options.workingDirectory ?? mcpState.workingDirectory,
      });
      // 需要授权时结束恢复：恢复期不弹交互授权，重试也不会成功。
      if (
        status.status === "connected" ||
        status.status === "disabled" ||
        status.status === "untrusted" ||
        status.failureKind === "official_origin_untrusted" ||
        status.failureKind === "oauth_authorization_failed"
      )
        break;
    }
    return status;
  })()
    .catch((error) => {
      if (abortController.signal.aborted || !isCurrentConnection(mcpState, name, generation))
        return mcpState.records.get(name)?.status ?? record.status;
      return failConnection(mcpState, { name, config, generation, startedAt, error });
    })
    .then((status) => {
      // 连接任务末尾是失败的唯一提交方；修复前 failConnection 也提交，订阅者会收到两次终态。
      if (isCurrentConnection(mcpState, name, generation) && record.status.status !== "connected") {
        commitUnavailable(mcpState, name, record, status);
      }
      return mcpState.records.get(name)?.status ?? status;
    });
  record.connecting = connecting;
  // 过去 `oauthAuthorizationTimeoutMs`（session 的 15 秒）被当成 OAuth 事务寿命，
  // 15 秒后连同 callback listener 一起关掉，真人根本来不及在浏览器里完成授权（现场证据：
  // 一次成功授权耗时约 74 秒）。现在它只作为**本 caller 的等待预算**：到点返回当时的
  // snapshot（含授权 URL），后台连接与 300 秒授权事务继续存活。
  return await waitForSharedConnection(mcpState, name, record, options);
}

/** 失效先撤销执行资格并登记恢复，所有事件与探测共用同一个转换。 */
export function invalidateConnection(
  mcpState: McpState,
  name: string,
  generation: number,
  client: McpClient,
): boolean {
  const record = mcpState.records.get(name);
  if (!isCurrentConnection(mcpState, name, generation) || record?.client !== client) return false;
  if (record.status.status !== "connected") {
    // discovery 的响应与断连可能相邻到达；已关闭的候选不能随后提交为 ready。
    record.client = undefined;
    return false;
  }
  // 修复原因：内建 node_repl 进程被外部终止（例如 `pkill -f node`）后过去按普通 stdio 进入 failed。
  // 会话视图在下一步撤下它的工具，模型不再调用，执行准入重连到不了；同 workspace 的新会话
  // 也复用这条 failed 记录，整个 workspace 的 node_repl 一直不可用。内建 server 不在设置页列出，
  // 用户也无法手动重连，所以由 adapter 立即走后台恢复，并限制重启频率。
  if (
    record.config.type === "http" ||
    record.config.type === "sse" ||
    admitBuiltinRestart(mcpState, name, record.config)
  ) {
    // 同步关闭旧 client：在途请求（包括触发失效的那次）一律以连接关闭结束，HTTP 调用据此重试一次；
    // 结果不取决于关闭任务与各请求错误传播的先后。
    client.onclose = undefined;
    void client.close().catch(() => undefined);
    // 同步登记 pending 并保留有效目录；关闭旧连接、有限重试由同一任务完成。
    void startConnection(mcpState, name, record.config, {}, { recovering: true });
  } else {
    nextConnectionGeneration(mcpState, name);
    record.abortController?.abort(new Error("MCP connection closed"));
    commitUnavailable(
      mcpState,
      name,
      record,
      createStatus(record.config, "failed", {
        error: "MCP server connection closed unexpectedly",
        errorCode: "ConnectionClosed",
        failureKind: "unexpected_disconnect",
      }),
    );
  }
  return true;
}

/**
 * 来源 builtin 的 stdio server 意外退出后能否自动重启：窗口内未到上限就登记这一次。
 * builtin 包括宿主注入的 node_repl 和官方市场插件声明的 server。
 */
export function admitBuiltinRestart(
  mcpState: McpState,
  name: string,
  config: McpServerConfig,
): boolean {
  if (config.type !== "stdio" || config.source?.kind !== "builtin") return false;
  const now = Date.now();
  const recent = (mcpState.builtinRestarts.get(name) ?? []).filter(
    (restartedAt) => now - restartedAt < MCP_BUILTIN_RESTART_WINDOW_MS,
  );
  const admitted = recent.length < MCP_BUILTIN_RESTART_LIMIT;
  if (admitted) recent.push(now);
  else
    mcpState.logger?.warn("MCP built-in server restart limit reached", {
      event: "mcp.server.restart.limit_reached",
      mcpServerName: name,
      restartCount: recent.length,
      windowMs: MCP_BUILTIN_RESTART_WINDOW_MS,
    });
  mcpState.builtinRestarts.set(name, recent);
  return admitted;
}

export function waitForSharedConnection(
  mcpState: McpState,
  name: string,
  record: McpServerRecord,
  options: McpConnectOptions,
): Promise<McpServerStatus> {
  const connecting = record.connecting;
  if (!connecting) return Promise.resolve(record.status);
  if (options.oauthAuthorizationTimeoutMs === undefined && !options.signal) {
    return connecting;
  }

  // 共享任务的失败保留原样；只有本 caller 的等待取消/超时转换成状态返回。
  const outcome = connecting.then(
    (status) => ({ status }),
    (error: unknown) => ({ error }),
  );
  return withTimeout(
    outcome,
    options.oauthAuthorizationTimeoutMs,
    "MCP connection wait timed out",
    options.signal,
  )
    .catch(() => ({ status: mcpState.records.get(name)?.status ?? record.status }))
    .then((result) => {
      if ("error" in result) throw result.error;
      return result.status;
    });
}

export async function openServerConnection(
  mcpState: McpState,
  input: {
    config: McpServerConfig;
    generation: number;
    name: string;
    /** false 表示恢复期：遇到需要交互授权的错误直接失败，不打开授权页面。 */
    interactive: boolean;
    oauthAuthorizationTimeoutMs?: number;
    /** 工具调用遇到授权错误：先完成交互授权再建立连接。 */
    oauthTrigger?: InteractiveAuthorizationTrigger;
    abortController: AbortController;
    timeoutMs: number;
    workingDirectory?: string;
    oauthAuthorizationAttempted?: boolean;
  },
): Promise<McpServerStatus> {
  const {
    config,
    generation,
    name,
    interactive,
    oauthAuthorizationAttempted = false,
    oauthAuthorizationTimeoutMs,
    abortController,
    timeoutMs,
    workingDirectory,
  } = input;
  const signal = abortController.signal;
  const startedAt = Date.now();
  if (input.oauthTrigger && config.type !== "stdio") {
    const oauthConfig = resolveAuthorizationCodeOAuthConfig(config);
    if (oauthConfig)
      return authorizeThenConnect(
        mcpState,
        input,
        config,
        oauthConfig,
        input.oauthTrigger,
        startedAt,
      );
  }
  let client: McpClient | undefined;
  let connectDurationMs: number | undefined;
  let getRecentStderr: (() => string | undefined) | undefined;
  let listToolsDurationMs: number | undefined;
  let transport: McpTransport | undefined;
  let failureKind: McpServerFailureKind =
    config.type === "stdio" ? "process_start_failed" : "network_unreachable";

  try {
    // 根因（MR !3089 评审 CR-02）：首次 stdio 连接要先准备 node fallback（文件 IO），原先在
    // createTransport 里裸等，不受连接超时与取消约束；IO 卡住时连接会一直停在 connecting。
    const nodeFallback =
      config.type === "stdio" && mcpState.nodeFallback
        ? await withTimeout(
            mcpState.nodeFallback.resolve(),
            timeoutMs,
            `MCP server ${name} node fallback preparation timed out after ${timeoutMs}ms`,
            signal,
          )
        : undefined;
    const transportBundle = await createTransport(
      mcpState,
      config,
      name,
      generation,
      oauthAuthorizationTimeoutMs,
      workingDirectory,
      signal,
      nodeFallback,
    );
    transport = transportBundle.transport;
    getRecentStderr = attachStdioLogging(mcpState, name, transport);
    client = new Client(
      {
        name: mcpState.clientName,
        version: mcpState.clientVersion,
      },
      {
        versionNegotiation: resolveVersionNegotiation(config, timeoutMs),
        capabilities: {
          // MCP Apps 规范：宿主经 `extensions["io.modelcontextprotocol/ui"]` 宣告能渲染的 UI mimeType，
          // 官方 SDK 的 server 据此决定是否下发 ui 资源（getUiCapability）。
          ...buildMcpAppsClientCapabilities(),
          // 只宣告 form 模式（url 模式不做）；server 据此选择 elicitation 形态。
          ...(mcpState.elicitation ? { elicitation: { form: {} } } : {}),
        },
      },
    );
    installElicitationHandler(mcpState, client, name);
    installNotificationHandlers(mcpState, client, name);
    updateCurrentRecord(mcpState, name, generation, {
      client,
      transport,
    });

    let mcpTransportPid: number | undefined;
    // stdio MCP 子进程死亡（如 node_repl 被 REPL cell 的异步错误击穿）不能完全
    // 静默——不记日志、状态停留在 connected，后续调用只会抛裸的 "Not connected"。
    // 挂 onclose 把意外断连显式化；主动关闭路径会先清掉 onclose（见 closeClientAndTransport）。
    client.onclose = () => {
      if (!invalidateConnection(mcpState, name, generation, client!)) return;
      const recentStderr = getRecentStderr?.();
      const processExit = getStdioTransportExitInfo(transport);
      mcpState.logger?.warn("MCP server connection lost", {
        ...mcpState.connectionContext,
        event: "mcp.server.connection_lost",
        mcpServerName: name,
        ...(mcpTransportPid != null ? { mcpTransportPid } : {}),
        ...(processExit
          ? { exitCode: processExit.exitCode, signal: processExit.signal ?? undefined }
          : {}),
        status: "failed",
        transport: config.type,
        ...(recentStderr ? { stderr: recentStderr } : {}),
      });
      if (
        config.type === "stdio" &&
        mcpState.connectionContext &&
        (processExit || !isStdioTransportProcessAlive(transport))
      ) {
        mcpState.processRegistry?.recordProcessClosed({
          connectionId: mcpState.connectionContext.mcpConnectionId,
        });
      }
    };
    if (config.type === "sse" || config.type === "http") {
      // SDK 不为 SSE 断流或 HTTP 会话过期派发 onclose，统一交给连接恢复 owner。
      // 修复前任何带 session 的 404 都重建连接；只实现 POST 的有状态 server 对 GET 返回 404，
      // 连接会在 discovery 期间被反复判死。GET 打开事件流失败现在只记日志。
      client.onerror = (error) => {
        if (config.type === "sse") {
          if (error instanceof SseError) invalidateConnection(mcpState, name, generation, client!);
          return;
        }
        if (!(transport instanceof StreamableHTTPClientTransport)) return;
        const kind = classifyTransportError(error, { sessionId: transport.sessionId });
        if (kind === "session_expired") invalidateConnection(mcpState, name, generation, client!);
        else if (kind === "stream_open_failed")
          mcpState.logger?.debug("MCP server event stream unavailable", {
            event: "mcp.server.event_stream_unavailable",
            mcpServerName: name,
            httpStatus: error instanceof SdkHttpError ? error.status : undefined,
          });
      };
    }

    const connectStartedAt = Date.now();
    await withTimeout(
      client.connect(transport),
      timeoutMs,
      `MCP server ${name} connection timed out after ${timeoutMs}ms`,
      signal,
    );
    connectDurationMs = Date.now() - connectStartedAt;

    failureKind = "tool_list_failed";
    const listToolsStartedAt = Date.now();
    const listed = await withTimeout(
      client.listTools(),
      timeoutMs,
      `MCP server ${name} tool listing timed out after ${timeoutMs}ms`,
      signal,
    );
    listToolsDurationMs = Date.now() - listToolsStartedAt;
    const tools = listed.tools.map((tool) =>
      normalizeMcpToolDescriptor(
        name,
        tool,
        config.timeoutMs,
        // 只有 http 形态置位。这个标记的用途是**信任结果里的结构化标识**
        // （额度耗尽 / 无套餐），因此判据必须是"结果由谁产出"：
        //   - http：结果来自 Ling 后端。fetch wrapper 对每次请求校验 origin；登录态只在
        //     tools/call 解析，缺失时由同一可信后端返回结构化 coding_plan_required；
        //   - stdio：结果由插件进程自己产出，可以任意伪造 `{"error_code":"quota_exceeded"}`，
        //     从而在用户输入框上方弹出"额度用完 / 请开通 Coding Plan"的误导提示。
        // 原判据是 `type !== "sse"`，把 stdio 一起放了进来，等于这道门槛在 stdio 上为零。
        // 注意这不是在挡凭证外泄（那由 origin 校验负责），而是在挡**结果伪造**。
        config.type === "http" && config.auth?.type === LING_OFFICIAL_MCP_AUTH_TYPE,
        config.alwaysLoad,
      ),
    );
    const negotiatedProtocolEra = client.getProtocolEra();
    const negotiatedProtocolVersion = client.getNegotiatedProtocolVersion();
    const status = createStatus(config, "connected", {
      protocolEra: negotiatedProtocolEra,
      toolCount: tools.length,
    });
    if (!isCurrentConnection(mcpState, name, generation)) {
      await closeClientAndTransport(mcpState, name, client, transport);
      return mcpState.records.get(name)?.status ?? status;
    }
    const record = mcpState.records.get(name)!;
    if (!commitConnected(mcpState, name, record, client, tools, status))
      throw new SdkError(SdkErrorCode.ConnectionClosed, "Connection closed");
    mcpState.connectionDiagnosticByServer.delete(name);
    // 工具发现由生产侧刷新；进程生命周期沿用 LING 的清理登记表。
    void refreshTools(mcpState, name);
    mcpTransportPid = getStdioTransportPid(transport);
    if (mcpTransportPid != null && mcpState.connectionContext) {
      mcpState.processRegistry?.recordProcessStarted({
        connectionId: mcpState.connectionContext.mcpConnectionId,
        pid: mcpTransportPid,
      });
    }
    // 此前连接日志只记录 transport，auto 协商后无法判断实际走 modern 还是 legacy。
    // 同时记录配置策略和 SDK 握手结果，避免把 `auto` 误当成最终协议版本。
    // 连接池上下文和 stdio transport PID 过去未进入同一事件，无法关联 session、
    // workspace、协议版本和真实子进程；stdio PID 只代表最终会话 transport，不代表 probe child。
    mcpState.logger?.info("MCP server connected", {
      ...mcpState.connectionContext,
      connectDurationMs,
      durationMs: Date.now() - startedAt,
      event: "mcp.server.connected",
      listToolsDurationMs,
      mcpClientName: mcpState.clientName,
      mcpClientVersion: mcpState.clientVersion,
      mcpProtocolEra: negotiatedProtocolEra ?? "unknown",
      mcpProtocolVersion: negotiatedProtocolVersion ?? "unknown",
      mcpServerName: name,
      ...(mcpTransportPid != null ? { mcpTransportPid } : {}),
      mcpVersionNegotiationMode: formatVersionNegotiationMode(config),
      status: "completed",
      toolCount: tools.length,
      transport: config.type,
    });
    return status;
  } catch (error) {
    // 过去这里等的是旧 provider 自己开的 listener，且用 session 的 15 秒预算做
    // 硬关闭——15 秒是 caller 的等待预算，不是授权事务的寿命。现在按错误类型判定是否需要
    // 交互授权，并把授权交给 Phase 2 独立事务（独立锁、fresh DCR、300 秒事务 TTL）。
    const trigger = oauthAuthorizationAttempted
      ? undefined
      : classifyInteractiveAuthorizationTrigger(error);
    const authorizationCodeOAuthConfig =
      trigger && config.type !== "stdio" ? resolveAuthorizationCodeOAuthConfig(config) : undefined;
    if (trigger && authorizationCodeOAuthConfig && !interactive) {
      // 恢复期不打开授权页面：修复前 5 次恢复各自发起一次交互授权。结果对模型表现为 needs-auth，
      // 由用户在设置页显式重连或下一次工具调用时授权。
      return failConnection(mcpState, {
        client,
        config,
        connectDurationMs,
        error,
        failureKind: "oauth_authorization_failed",
        generation,
        getRecentStderr,
        listToolsDurationMs,
        name,
        startedAt,
        transport,
      });
    }
    if (trigger && authorizationCodeOAuthConfig && config.type !== "stdio") {
      // negotiation 失败时 SDK 已关闭 transport，不可复用；Phase 2 也不需要 transport。
      await closeClientAndTransport(mcpState, name, client, transport);
      const outcome = await runInteractiveOAuthAuthorization(mcpState, {
        config,
        generation,
        name,
        oauthConfig: authorizationCodeOAuthConfig,
        serverUrl: config.url,
        signal,
        trigger,
      });
      if (outcome.status === "authorized" || outcome.status === "already-authorized") {
        return await openServerConnection(mcpState, {
          ...input,
          oauthAuthorizationAttempted: true,
        });
      }
      // client/transport 已在进入 Phase 2 前关闭，这里不再传入；failureKind 沿用
      // 诊断分类，让设置页把"授权没完成"与网络/进程类失败区分开。
      return failConnection(mcpState, {
        config,
        connectDurationMs,
        error:
          outcome.status === "pending"
            ? new Error(
                `MCP server ${name} OAuth authorization is still in progress; complete it in the browser and reconnect`,
              )
            : outcome.error,
        failureKind: "oauth_authorization_failed",
        generation,
        getRecentStderr,
        listToolsDurationMs,
        name,
        startedAt,
      });
    }
    // `protocol_negotiation_failed` 枚举与 UI 文案在 shared/i18n 里早已存在，但 adapter
    // 侧一直没有产出方——auto/pin 模式下 SDK 的 server/discover probe 硬失败（典型：飞书项目
    // MCP 对未知方法回 HTTP 200 + id:null 的非标 JSON-RPC error，body 过不了
    // JSONRPCMessageSchema）会一路落到默认 failureKind "network_unreachable"，设置页因此
    // 显示误导性的"网络不可达"。这里按结构化错误类型（SdkErrorCode / isInstance）识别 SDK
    // 协商失败并产出正确分类，不依赖错误文本；withTimeout 不包装错误（timeout.ts 只透传
    // reject），cause 链仅作防御性兜底。
    const negotiationFailureKind = isProtocolNegotiationFailure(error)
      ? ("protocol_negotiation_failed" as const)
      : undefined;
    return failConnection(mcpState, {
      client,
      config,
      connectDurationMs,
      error,
      generation,
      getRecentStderr,
      listToolsDurationMs,
      name,
      startedAt,
      transport,
      failureKind: negotiationFailureKind ?? failureKind,
    });
  }
}

/** 调用期授权：Phase 2 交互授权成功后再按普通连接建立，失败收敛为 oauth_authorization_failed。 */
export async function authorizeThenConnect(
  mcpState: McpState,
  input: Parameters<typeof openServerConnection>[1],
  config: Extract<McpServerConfig, { type: "http" | "sse" }>,
  oauthConfig: AuthorizationCodeOAuthConfig,
  trigger: InteractiveAuthorizationTrigger,
  startedAt: number,
): Promise<McpServerStatus> {
  const outcome = await runInteractiveOAuthAuthorization(mcpState, {
    config,
    generation: input.generation,
    name: input.name,
    oauthConfig,
    serverUrl: config.url,
    signal: input.abortController.signal,
    trigger,
  });
  if (outcome.status === "authorized" || outcome.status === "already-authorized") {
    return openServerConnection(mcpState, {
      ...input,
      oauthTrigger: undefined,
      oauthAuthorizationAttempted: true,
    });
  }
  return failConnection(mcpState, {
    config,
    error:
      outcome.status === "pending"
        ? new Error(
            `MCP server ${input.name} OAuth authorization is still in progress; complete it in the browser and reconnect`,
          )
        : outcome.error,
    failureKind: "oauth_authorization_failed",
    generation: input.generation,
    name: input.name,
    startedAt,
  });
}

export async function createTransport(
  mcpState: McpState,
  config: McpServerConfig,
  serverName: string,
  generation: number,
  _oauthAuthorizationTimeoutMs?: number,
  workingDirectory?: string,
  signal?: AbortSignal,
  nodeFallback?: McpNodeFallback,
): Promise<{ transport: McpTransport }> {
  if (config.type === "stdio") {
    return {
      transport: new ProcessTreeStdioClientTransport({
        command: config.command,
        args: config.args ?? [],
        cwd: config.cwd
          ? resolve(workingDirectory ?? mcpState.workingDirectory ?? process.cwd(), config.cwd)
          : (workingDirectory ?? mcpState.workingDirectory),
        // fallback 在 server env 之后合并：插件自带 PATH 时 shim 目录仍追加在末尾。
        env: applyMcpNodeFallbackEnv(
          {
            ...buildMcpStdioEnv({ env: mcpState.env, network: mcpState.network }),
            ...config.env,
          },
          nodeFallback,
        ),
        stderr: "pipe",
        ...(isOfficialAuthConfig(config) && config.official
          ? {
              requestMetaProvider: async () => {
                const authMeta = await resolveOfficialStdioAuthMeta(
                  mcpState,
                  serverName,
                  config,
                  signal,
                );
                return authMeta ? { [OFFICIAL_MCP_AUTH_META_KEY]: authMeta } : undefined;
              },
            }
          : {}),
      }),
    };
  }

  // 服务端停掉时 HTTP/SSE 不派发 onclose；连续网络失败由同一失效入口进入恢复。
  const onNetworkFailures = () => {
    const client = mcpState.records.get(serverName)?.client;
    if (client) invalidateConnection(mcpState, serverName, generation, client);
  };
  const fetch = countNetworkFailures(
    createMcpTransportFetch({
      env: mcpState.env,
      network: mcpState.network,
    }),
    onNetworkFailures,
  );
  if (config.type === "http") {
    const officialAuthFetch = createOfficialAuthFetch(mcpState, config, serverName, generation);
    return {
      transport: new StreamableHTTPClientTransport(new URL(config.url), {
        // 官方鉴权路径下 authProvider 必为 undefined：不落 OAuth 凭据、
        // 不起 localhost 回调 server、401/403 不转授权流程。
        authProvider: createOAuthClientProvider(mcpState, serverName, config),
        fetch: officialAuthFetch
          ? countNetworkFailures(officialAuthFetch, onNetworkFailures)
          : fetch,
        requestInit: config.headers ? { headers: config.headers } : undefined,
        // GET 事件流中断不代表 MCP session 失效；SDK 只恢复该流，保留并行 POST。
      }),
    };
  }

  return {
    transport: new SSEClientTransport(new URL(config.url), {
      authProvider: createOAuthClientProvider(mcpState, serverName, config),
      fetch,
      requestInit: config.headers ? { headers: config.headers } : undefined,
    }),
  };
}
