import { SdkError, SdkErrorCode } from "@modelcontextprotocol/client";
import type {
  McpCallToolOptions,
  McpListResourcesRequest,
  McpListResourcesResult,
  McpListResourceTemplatesResult,
  McpReadResourceRequest,
  McpReadResourceResult,
  McpResourceSubscriptionRequest,
  McpServerStatus,
} from "@ling/contracts";
import { McpResourceSubscribeUnsupportedError } from "@ling/contracts";
import {
  createMcpDeadline,
  remainingMcpDeadlineMs,
  waitWithinMcpDeadline,
  type McpDeadline,
} from "./timeout.js";
import { McpState } from "./mcp-state.js";
import {
  pickResourceDescriptor,
  DEFAULT_MCP_TIMEOUT_MS,
  type McpServerRecord,
  isPeerAnsweredError,
  type McpClient,
  isRecord,
} from "./mcp-shared.js";
import { startConnection } from "./mcp-connections.js";

export async function listResources(
  mcpState: McpState,
  request: McpListResourcesRequest,
  options: McpCallToolOptions = {},
): Promise<McpListResourcesResult> {
  const { record, deadline, timeoutMessage } = await resolveForResourceRequest(
    mcpState,
    request.serverName,
    "resources/list",
    options,
  );
  const result = await record.client.listResources(
    request.cursor ? { cursor: request.cursor } : {},
    { signal: options.signal, timeout: remainingMcpDeadlineMs(deadline, timeoutMessage) },
  );
  return {
    resources: (result.resources ?? []).map((resource) => {
      const { uri, ...rest } = pickResourceDescriptor(resource);
      return { uri: uri ?? "", ...rest };
    }),
    ...(typeof result.nextCursor === "string" ? { nextCursor: result.nextCursor } : {}),
  };
}

export async function listResourceTemplates(
  mcpState: McpState,
  request: McpListResourcesRequest,
  options: McpCallToolOptions = {},
): Promise<McpListResourceTemplatesResult> {
  const { record, deadline, timeoutMessage } = await resolveForResourceRequest(
    mcpState,
    request.serverName,
    "resources/templates/list",
    options,
  );
  const result = await record.client.listResourceTemplates(
    request.cursor ? { cursor: request.cursor } : {},
    { signal: options.signal, timeout: remainingMcpDeadlineMs(deadline, timeoutMessage) },
  );
  return {
    resourceTemplates: (result.resourceTemplates ?? []).map((template) => {
      const item = template as Record<string, unknown>;
      return {
        uriTemplate: typeof item.uriTemplate === "string" ? item.uriTemplate : "",
        ...pickResourceDescriptor(item, false),
      };
    }),
    ...(typeof result.nextCursor === "string" ? { nextCursor: result.nextCursor } : {}),
  };
}

export async function subscribeResource(
  mcpState: McpState,
  request: McpResourceSubscriptionRequest,
  options: McpCallToolOptions = {},
): Promise<void> {
  options.signal?.throwIfAborted();
  const registration = mcpState.resourceSubscriptions.begin(
    request.serverName,
    request.uri,
    request.subscriberKey,
  );
  try {
    const { record, deadline, timeoutMessage } = await resolveForResourceRequest(
      mcpState,
      request.serverName,
      "resources/subscribe",
      options,
    );
    if (!record.client.getServerCapabilities()?.resources?.subscribe) {
      throw new McpResourceSubscribeUnsupportedError(request.serverName);
    }
    await waitWithinMcpDeadline(
      syncResourceSubscription(mcpState, request.serverName, record, request.uri),
      deadline,
      timeoutMessage,
      options.signal,
    );
    options.signal?.throwIfAborted();
    registration.commit();
  } catch (error) {
    // 单次取消不能删掉同 key 已成功或仍在等待的登记；仅归零时收敛远端副作用。
    if (registration.release()) {
      void unsubscribeOnServer(mcpState, request.serverName, request.uri, {});
    }
    throw error;
  }
  mcpState.logger?.info("MCP resource subscribed", {
    event: "mcp.resource.subscribe",
    mcpServerName: request.serverName,
    uri: request.uri,
    status: "completed",
  });
}

export async function unsubscribeResource(
  mcpState: McpState,
  request: McpResourceSubscriptionRequest,
  options: McpCallToolOptions = {},
): Promise<void> {
  const removed = mcpState.resourceSubscriptions.remove(
    request.serverName,
    request.uri,
    request.subscriberKey,
  );
  if (!removed?.last) return;
  await unsubscribeOnServer(mcpState, request.serverName, request.uri, options);
}

export async function unsubscribeResourcesBySubscriber(
  mcpState: McpState,
  subscriberKeyPrefix: string,
): Promise<number> {
  const released = mcpState.resourceSubscriptions.removeByPrefix(subscriberKeyPrefix);
  for (const { serverName, uri } of released) {
    await unsubscribeOnServer(mcpState, serverName, uri, {});
  }
  return released.length;
}

export function resourceSubscriptionCounts(
  mcpState: McpState,
): Record<string, Record<string, number>> {
  return mcpState.resourceSubscriptions.counts();
}

export async function unsubscribeOnServer(
  mcpState: McpState,
  serverName: string,
  uri: string,
  options: McpCallToolOptions,
): Promise<void> {
  const record = mcpState.records.get(serverName);
  if (!record?.client || record.status.status !== "connected") return;
  try {
    const sent = await waitWithinMcpDeadline(
      syncResourceSubscription(mcpState, serverName, record, uri),
      createMcpDeadline(options.timeoutMs ?? record.config.timeoutMs ?? DEFAULT_MCP_TIMEOUT_MS),
      `MCP resources/unsubscribe ${serverName} timed out`,
      options.signal,
    );
    // 远端本来就没有订阅时不发 RPC；修复前这种情况也记录"退订完成"，日志与实际请求不符。
    if (!sent) return;
    mcpState.logger?.info("MCP resource unsubscribed", {
      event: "mcp.resource.unsubscribe",
      mcpServerName: serverName,
      uri,
      status: "completed",
    });
  } catch (error) {
    // 退订失败只记日志：登记表已清，server 多发的通知因没有订阅者会被丢弃。
    mcpState.logger?.warn("MCP resource unsubscribe failed", {
      event: "mcp.resource.unsubscribe",
      mcpServerName: serverName,
      uri,
      error: error instanceof Error ? error.message : String(error),
      status: "failed",
    });
  }
}

/** 同 URI 的远端副作用按序完成；发送时读取登记表。返回本次是否真正发出了订阅/退订请求。 */
export function syncResourceSubscription(
  mcpState: McpState,
  serverName: string,
  record: McpServerRecord,
  uri: string,
): Promise<boolean> {
  const client = record.client;
  const states = (record.resourceSubscriptions ??= new Map());
  const state: { subscribed: boolean | undefined; task?: Promise<boolean> } = states.get(uri) ?? {
    subscribed: false,
  };
  states.set(uri, state);
  // 前一请求的错误由其 caller 或恢复入口处理；后续意图仍需有机会收敛。
  const task = (state.task ?? Promise.resolve())
    .catch(() => {})
    .then(async () => {
      if (
        mcpState.records.get(serverName) !== record ||
        !client ||
        record.client !== client ||
        record.status.status !== "connected"
      )
        throw new SdkError(SdkErrorCode.ConnectionClosed, "Connection closed");
      record.abortController?.signal.throwIfAborted();
      const subscribed = mcpState.resourceSubscriptions.subscribers(serverName, uri).length > 0;
      if (subscribed === state.subscribed) return false;
      const options = {
        signal: record.abortController?.signal,
        timeout: record.config.timeoutMs ?? DEFAULT_MCP_TIMEOUT_MS,
      };
      try {
        if (subscribed) await client.subscribeResource({ uri }, options);
        else await client.unsubscribeResource({ uri }, options);
        state.subscribed = subscribed;
        return true;
      } catch (error) {
        // 服务端明确拒绝时远端状态不变；其他失败不证明远端未执行，下一次申请必须重新确认。
        // 修复前拒绝也置为未知，随后会多发一次无意义的退订。
        if (!isPeerAnsweredError(error)) state.subscribed = undefined;
        throw error;
      }
    })
    .finally(() => {
      if (state.task !== task) return;
      state.task = undefined;
      if (state.subscribed === false) states.delete(uri);
    });
  state.task = task;
  return task;
}

export async function resolveForResourceRequest(
  mcpState: McpState,
  serverName: string,
  operation: string,
  options: McpCallToolOptions,
): Promise<{
  record: McpServerRecord & { client: McpClient };
  deadline: McpDeadline;
  timeoutMessage: string;
}> {
  const timeoutMs =
    options.timeoutMs ??
    mcpState.records.get(serverName)?.config.timeoutMs ??
    DEFAULT_MCP_TIMEOUT_MS;
  const deadline = createMcpDeadline(timeoutMs);
  const timeoutMessage = `MCP ${operation} ${serverName} timed out after ${timeoutMs}ms`;
  const record = await resolveConnectedRecord(
    mcpState,
    serverName,
    deadline,
    timeoutMessage,
    options.signal,
  );
  return { record, deadline, timeoutMessage };
}

export async function readResource(
  mcpState: McpState,
  request: McpReadResourceRequest,
  options: McpCallToolOptions = {},
): Promise<McpReadResourceResult> {
  const timeoutMs =
    options.timeoutMs ??
    mcpState.records.get(request.serverName)?.config.timeoutMs ??
    DEFAULT_MCP_TIMEOUT_MS;
  const deadline = createMcpDeadline(timeoutMs);
  const timeoutMessage = `MCP resource ${request.serverName} ${request.uri} timed out after ${timeoutMs}ms`;
  const record = await resolveConnectedRecord(
    mcpState,
    request.serverName,
    deadline,
    timeoutMessage,
    options.signal,
  );
  const result = await record.client.readResource(
    { uri: request.uri },
    { signal: options.signal, timeout: remainingMcpDeadlineMs(deadline, timeoutMessage) },
  );
  return {
    contents: (result.contents ?? []).map((content) => {
      const item = content as Record<string, unknown>;
      return {
        uri: typeof item.uri === "string" ? item.uri : request.uri,
        ...(typeof item.mimeType === "string" ? { mimeType: item.mimeType } : {}),
        ...(typeof item.text === "string" ? { text: item.text } : {}),
        ...(typeof item.blob === "string" ? { blob: item.blob } : {}),
        ...(isRecord(item._meta) ? { _meta: item._meta } : {}),
      };
    }),
  };
}

/**
 * callTool / readResource 共用：等待共享 connecting 任务、对已断连 record 重连一次、
 * 返回处于 connected 的 record。抽出来是为了让资源读取与工具调用走完全相同的恢复路径。
 */
export async function resolveConnectedRecord(
  mcpState: McpState,
  serverName: string,
  deadline: McpDeadline,
  timeoutMessage: string,
  signal: AbortSignal | undefined,
): Promise<McpServerRecord & { client: McpClient }> {
  const pending = connectionTask(mcpState, serverName);
  if (pending) {
    // 等待只限制本 caller 的预算，连接任务由记录持有，不能取消其他租约的连接。
    await waitWithinMcpDeadline(
      pending.then(() => undefined),
      deadline,
      timeoutMessage,
      signal,
    );
  }

  const record = mcpState.records.get(serverName);
  if (!record?.client || record.status.status !== "connected") {
    throw new Error(`MCP server is not connected: ${serverName}`);
  }
  return record as McpServerRecord & { client: McpClient };
}

/** 执行准入与 MCP App 打开时调用：复用已有任务；显式断开或 stdio 意外断连的记录重新连接。 */
export function connectionTask(
  mcpState: McpState,
  name: string,
): Promise<McpServerStatus> | undefined {
  const record = mcpState.records.get(name);
  if (!record || record.connecting) return record?.connecting;
  if (
    record.status.status === "disconnected" ||
    record.status.failureKind === "unexpected_disconnect"
  )
    // 保留了目录的记录（内建 server 超过重启上限）重连期间目录不变；其余记录没有目录，行为不变。
    return startConnection(
      mcpState,
      name,
      record.config,
      {},
      { retainTools: record.toolsVersion !== undefined },
    );
  return undefined;
}
