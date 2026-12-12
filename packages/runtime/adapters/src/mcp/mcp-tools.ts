import { StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import type {
  McpCallToolOptions,
  McpCallToolRequest,
  McpContentBlock,
  McpToolCallResult,
} from "@ling/contracts";
import { mcpConfigKey, LING_MCP_SERVER_REQUEST_ID_META_KEY } from "@ling/contracts";
import {
  classifyInteractiveAuthorizationTrigger,
  type InteractiveAuthorizationTrigger,
} from "./oauth-errors.js";
import { isRetryableCallError } from "./transport-errors.js";
import {
  createMcpDeadline,
  McpTimeoutError,
  remainingMcpDeadlineMs,
  waitWithinMcpDeadline,
  type McpDeadline,
} from "./timeout.js";
import { McpState } from "./mcp-state.js";
import {
  DEFAULT_MCP_TIMEOUT_MS,
  resolveAuthorizationCodeOAuthConfig,
  type McpServerRecord,
  type McpClient,
  MCP_RECONNECT_WAIT_MS,
  mcpRequestMeta,
  isRecord,
} from "./mcp-shared.js";
import { appConnectionSnapshot } from "./mcp-lifecycle.js";
import { resolveConnectedRecord } from "./mcp-resources.js";
import { startConnection, invalidateConnection } from "./mcp-connections.js";
import { watchAuthorizationLink, takeServerRequestId } from "./mcp-authorization.js";

export async function callTool(
  mcpState: McpState,
  request: McpCallToolRequest,
  options: McpCallToolOptions = {},
): Promise<McpToolCallResult> {
  const timeoutMs =
    options.timeoutMs ??
    mcpState.records.get(request.serverName)?.config.timeoutMs ??
    DEFAULT_MCP_TIMEOUT_MS;
  const deadline = createMcpDeadline(timeoutMs);
  const timeoutMessage = `MCP tool ${request.serverName}/${request.toolName} timed out after ${timeoutMs}ms`;
  if (options.appConnection) {
    // MCP App 只能在打开时的连接上执行：换代后拒绝，不重试，也不在调用中做授权恢复。
    const snapshot = appConnectionSnapshot(mcpState, request.serverName);
    const current = mcpState.records.get(request.serverName);
    if (
      !snapshot ||
      snapshot.identity !== options.appConnection.identity ||
      snapshot.generation !== options.appConnection.generation ||
      !current?.client
    )
      throw new Error("MCP App connection changed");
    options.signal?.throwIfAborted();
    return await callToolOnClient(
      mcpState,
      current.client,
      request,
      remainingMcpDeadlineMs(deadline, timeoutMessage),
      options.signal,
      options.onProgress,
    );
  }

  // 模型调用晚绑定当前 client：同配置重连后的新连接直接可用，不固定连接身份。
  const record = await resolveConnectedRecord(
    mcpState,
    request.serverName,
    deadline,
    timeoutMessage,
    options.signal,
  );
  // 只有调用开始时已分配 session 的 404 才表示会话过期；无状态 server 的 404 是普通错误。
  const hadSessionId =
    record.transport instanceof StreamableHTTPClientTransport &&
    record.transport.sessionId !== undefined;
  try {
    return await callToolOnClient(
      mcpState,
      record.client,
      request,
      remainingMcpDeadlineMs(deadline, timeoutMessage),
      options.signal,
      options.onProgress,
    );
  } catch (error) {
    const trigger =
      record.config.type !== "stdio" && resolveAuthorizationCodeOAuthConfig(record.config)
        ? classifyInteractiveAuthorizationTrigger(error)
        : undefined;
    if (!trigger && !isRetryableCallError(error, { type: record.config.type, hadSessionId }))
      throw error;
    const revived = await reconnectForRetry(mcpState, {
      name: request.serverName,
      record,
      toolName: request.toolName,
      deadline,
      timeoutMessage,
      options,
      ...(trigger ? { trigger } : {}),
    });
    if (!revived) throw error;
    return await callToolOnClient(
      mcpState,
      revived.client,
      request,
      remainingMcpDeadlineMs(deadline, timeoutMessage),
      options.signal,
      options.onProgress,
    );
  }
}

/**
 * 工具调用重试前的唯一入口：自己的记录仍是当前记录时先发起重连（授权错误走调用期授权），
 * 再在 `min(重连等待上限, 剩余预算)` 内等待当前连接任务。修复前会话过期、未发送和授权失效
 * 各有一条恢复路径和各自的目标校验；现在只检查连接是否仍属于这次调用：
 * adapter 未关闭、配置键相同、已连接、工具仍存在、租约持有方允许。
 */
export async function reconnectForRetry(
  mcpState: McpState,
  input: {
    name: string;
    record: McpServerRecord & { client: McpClient };
    toolName: string;
    deadline: McpDeadline;
    timeoutMessage: string;
    options: McpCallToolOptions;
    trigger?: InteractiveAuthorizationTrigger;
  },
): Promise<(McpServerRecord & { client: McpClient }) | undefined> {
  const { name, record, options } = input;
  if (mcpState.closed) return undefined;
  if (mcpState.records.get(name) === record && record.status.status === "connected") {
    if (input.trigger) {
      mcpState.logger?.warn("MCP tool call requires OAuth authorization", {
        event: "mcp.oauth.tool_call.authorization_required",
        mcpServerName: name,
        oauthTriggerReason: input.trigger.reason,
        status: "started",
        toolName: input.toolName,
      });
      void startConnection(mcpState, name, record.config, {}, { oauthTrigger: input.trigger });
    } else {
      // 服务端返回连接关闭时不会触发 onerror；由这里使当前连接失效。
      invalidateConnection(
        mcpState,
        name,
        mcpState.connectionGenerations.get(name) ?? 0,
        record.client,
      );
    }
  }
  const pending = mcpState.records.get(name);
  // 授权链接已发布时不再等待：这次调用以原始错误结束，由 core 按 needs-auth 状态改写结果，授权在后台继续。
  if (pending?.connecting && !pending.status.authorization) {
    const capAt = Date.now() + MCP_RECONNECT_WAIT_MS;
    const authorization = watchAuthorizationLink(mcpState, name);
    try {
      await waitWithinMcpDeadline(
        // 修复原因：调用期授权要等用户在浏览器里操作，修复前这次调用等满 30 s 才以工具超时结束，
        // 模型不知道需要用户授权。链接发布即结束等待。
        Promise.race([pending.connecting.then(() => undefined), authorization.published]),
        { ...input.deadline, expiresAt: Math.min(input.deadline.expiresAt, capAt) },
        input.timeoutMessage,
        options.signal,
      );
    } catch (error) {
      // 修复原因：重连等待上限先到时修复前报"工具超时"，模型误以为工具本身超时；返回原始错误。
      // 调用自身的预算先到期仍是工具超时。
      if (!(error instanceof McpTimeoutError) || capAt >= input.deadline.expiresAt) throw error;
      return undefined;
    } finally {
      authorization.dispose();
    }
  }
  options.signal?.throwIfAborted();
  const current = mcpState.records.get(name);
  if (
    mcpState.closed ||
    !current?.client ||
    current.status.status !== "connected" ||
    mcpConfigKey(current.config) !== mcpConfigKey(record.config) ||
    !current.tools.some((tool) => tool.toolName === input.toolName) ||
    options.retryAllowed?.() === false
  )
    return undefined;
  return current as McpServerRecord & { client: McpClient };
}

/** 调用期间登记 trace，server 在这段时间发起的 elicitation 才能归属到会话 / 工具行。 */
export async function callToolOnClient(
  mcpState: McpState,
  client: McpClient,
  request: McpCallToolRequest,
  timeoutMs: number,
  signal: AbortSignal | undefined,
  onProgress?: McpCallToolOptions["onProgress"],
): Promise<McpToolCallResult> {
  mcpState.activeCallTraces.set(request.serverName, {
    ...(request.trace?.sessionId ? { sessionId: String(request.trace.sessionId) } : {}),
    ...(request.trace?.turnId ? { turnId: String(request.trace.turnId) } : {}),
    ...(request.trace?.traceId ? { traceId: String(request.trace.traceId) } : {}),
  });
  try {
    return await callToolOnClientInner(mcpState, client, request, timeoutMs, signal, onProgress);
  } finally {
    mcpState.activeCallTraces.delete(request.serverName);
  }
}

export async function callToolOnClientInner(
  mcpState: McpState,
  client: McpClient,
  request: McpCallToolRequest,
  timeoutMs: number,
  signal: AbortSignal | undefined,
  onProgress?: McpCallToolOptions["onProgress"],
): Promise<McpToolCallResult> {
  // 工具调用此前完全无日志：超时时既看不到预算是多少，也无法区分"服务端慢"与
  // "客户端预算太小"。这里记录预算与耗时，但只记参数的 key（值可能是用户输入）。
  const logBase = {
    event: "mcp.tool.call",
    mcpServerName: request.serverName,
    mcpToolName: request.toolName,
    module: "adapters.mcp",
    timeoutMs,
  };
  const argumentKeys = Object.keys(request.arguments ?? {}).sort();
  mcpState.logger?.debug("MCP tool call started", {
    ...logBase,
    argumentKeys,
    status: "started",
  });

  const startedAt = Date.now();
  try {
    const result = await client.callTool(
      {
        name: request.toolName,
        arguments: request.arguments ?? {},
        ...(request.trace || request.runtimeScope || request.workspaceKey || request.workspacePath
          ? { _meta: mcpRequestMeta(request) }
          : {}),
      },
      {
        signal,
        timeout: timeoutMs,
        // 进度通知重置超时（A8）：长任务只要持续上报就不会被 timeoutMs 打断；总时长由工具级 _meta.timeoutMs 约束。
        resetTimeoutOnProgress: true,
        ...(onProgress
          ? {
              onprogress: (notification: { progress: number; total?: number; message?: string }) =>
                onProgress({
                  progress: notification.progress,
                  ...(notification.total !== undefined ? { total: notification.total } : {}),
                  ...(notification.message !== undefined ? { message: notification.message } : {}),
                }),
            }
          : {}),
      },
    );

    const durationMs = Date.now() - startedAt;
    const isError = typeof result.isError === "boolean" ? result.isError : false;
    // 官方 MCP 的 in-band 失败（配额耗尽、无套餐）是 HTTP 200 + isError，wrapper 那条
    // 非 2xx warn 覆盖不到；request id 也只有 wrapper 能看到，所以在这里按 span 取回。
    const serverRequestId = takeServerRequestId(mcpState, request.trace?.spanId);
    const outcome = {
      ...logBase,
      contentBlocks: Array.isArray(result.content) ? result.content.length : 0,
      durationMs,
      hasStructuredContent: result.structuredContent !== undefined,
      // 业务级失败（isError）与传输级失败不同，必须能分开统计。
      isError,
      ...(serverRequestId ? { serverRequestId } : {}),
    };
    if (isError) {
      // 之前 in-band 失败只有这条 debug，而生产 logger 最低级别是 Info——等于配额耗尽
      // 这类失败在生产日志里完全不可见。
      mcpState.logger?.warn("MCP tool returned an error", { ...outcome, status: "failed" });
    } else {
      mcpState.logger?.debug("MCP tool call completed", { ...outcome, status: "completed" });
    }

    const meta = isRecord(result._meta) ? result._meta : undefined;
    return {
      content: Array.isArray(result.content)
        ? (result.content as McpContentBlock[])
        : [{ type: "text", text: "" }],
      structuredContent: result.structuredContent,
      isError: typeof result.isError === "boolean" ? result.isError : undefined,
      // 只在失败时附加：成功路径上它是纯噪声。服务端已给的键一律不覆盖。
      _meta:
        isError && serverRequestId
          ? { ...meta, [LING_MCP_SERVER_REQUEST_ID_META_KEY]: serverRequestId }
          : meta,
    };
  } catch (error) {
    const durationMs = Date.now() - startedAt;
    const message = error instanceof Error ? error.message : String(error);
    // 判定是否为超时：SDK 超时会抛 MCP error code -32001 (RequestTimeout)，
    // 底层 fetch abort 抛 AbortError。两者都要能一眼认出，否则只能看到裸 message。
    const timedOut =
      /timed?\s*out|timeout/i.test(message) ||
      (error instanceof Error && error.name === "AbortError");
    // 传输级失败也带上：4xx/5xx 时 SDK 抛出的 message 里没有 request id。
    const serverRequestId = takeServerRequestId(mcpState, request.trace?.spanId);
    mcpState.logger?.warn("MCP tool call failed", {
      ...logBase,
      argumentKeys,
      durationMs,
      error: message,
      ...(serverRequestId ? { serverRequestId } : {}),
      errorName: error instanceof Error ? error.name : "unknown",
      status: "failed",
      timedOut,
      // 耗时贴着预算 ⇒ 是我们掐断的；远小于预算 ⇒ 是对端或网络断的。
      ...(timedOut ? { budgetExhausted: durationMs >= timeoutMs * 0.9 } : {}),
    });
    throw error;
  }
}
