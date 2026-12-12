import type { McpServerConfig, McpServerStatus, McpToolDescriptor } from "@ling/contracts";
import { mcpConfigKey } from "@ling/contracts";
import { LING_OFFICIAL_MCP_AUTH_TYPE } from "@ling/shared";
import { createHash } from "node:crypto";
import { normalizeMcpToolDescriptor } from "./descriptor.js";
import { terminateMcpStdioProcessTree } from "./process-tree.js";
import { ProcessTreeStdioClientTransport } from "./stdio-transport.js";
import { withTimeout } from "./timeout.js";
import { McpState } from "./mcp-state.js";
import {
  type McpServerRecord,
  DEFAULT_MCP_TIMEOUT_MS,
  MCP_TOOLS_REFRESH_ATTEMPTS,
  waitForMcpRetry,
  MCP_TOOLS_REFRESH_INITIAL_DELAY_MS,
  type McpClient,
  MCP_NOTIFICATION_TOOLS_LIST_CHANGED,
  MCP_NOTIFICATION_RESOURCES_UPDATED,
  MCP_NOTIFICATION_RESOURCES_LIST_CHANGED,
  MCP_NOTIFICATION_MESSAGE,
  type McpTransport,
  getStdioTransportPid,
  retainsCatalog,
} from "./mcp-shared.js";

export function notifySnapshot(mcpState: McpState): void {
  if (mcpState.snapshotNotificationPending) return;
  mcpState.snapshotNotificationPending = true;
  queueMicrotask(() => {
    mcpState.snapshotNotificationPending = false;
    for (const listener of mcpState.snapshotListeners) {
      // 修复前一个 listener 抛错会在 microtask 里成为未捕获异常（CLI 按致命错误退出），
      // 后面的 listener 也收不到通知。分发边界隔离每个订阅者，错误记 error 日志。
      try {
        listener();
      } catch (error) {
        mcpState.logger?.error(
          "MCP snapshot listener failed",
          error instanceof Error ? error : new Error(String(error)),
          { event: "mcp.snapshot.listener_failed" },
        );
      }
    }
  });
}

export function refreshTools(mcpState: McpState, name: string): Promise<void> {
  const record = mcpState.records.get(name);
  if (!record) return Promise.resolve();
  if (!record.toolsStale || record.status.status !== "connected") return Promise.resolve();
  record.toolsRefresh ??= Promise.resolve().then(() => runToolsRefresh(mcpState, name, record));
  return record.toolsRefresh;
}

export async function runToolsRefresh(
  mcpState: McpState,
  name: string,
  record: McpServerRecord,
): Promise<void> {
  // 刷新期间再收到 list_changed 会重新置脏，循环再拉一轮，保证最后一次通知不丢。
  // dirty 循环退出与清理任务槽必须同步，避免 Promise finally 前的新通知丢失。
  try {
    let failures = 0;
    while (record.toolsStale) {
      const client = record.client;
      if (
        !client ||
        mcpState.records.get(name) !== record ||
        record.status.status !== "connected"
      ) {
        return;
      }
      record.toolsStale = false;
      const timeoutMs = record.config.timeoutMs ?? DEFAULT_MCP_TIMEOUT_MS;
      try {
        const listed = await withTimeout(
          client.listTools(),
          timeoutMs,
          `MCP server ${name} tool listing timed out after ${timeoutMs}ms`,
        );
        const tools = listed.tools.map((tool) =>
          normalizeMcpToolDescriptor(
            name,
            tool,
            record.config.timeoutMs,
            record.config.type === "http" &&
              record.config.auth?.type === LING_OFFICIAL_MCP_AUTH_TYPE,
            record.config.alwaysLoad,
          ),
        );
        if (!commitConnected(mcpState, name, record, client, tools, record.status)) return;
        failures = 0;
        mcpState.logger?.info("MCP tool list refreshed after list_changed", {
          event: "mcp.tools.refreshed",
          mcpServerName: name,
          toolCount: record.tools.length,
        });
      } catch (error) {
        // 只留 dirty 会让一次性通知永久丢失；由连接所有者有限重试，读快照仍为纯读取。
        record.toolsStale = true;
        mcpState.logger?.warn("MCP tool list refresh failed", {
          event: "mcp.tools.refresh_failed",
          mcpServerName: name,
          error: error instanceof Error ? error.message : String(error),
        });
        if (
          ++failures >= MCP_TOOLS_REFRESH_ATTEMPTS ||
          mcpState.records.get(name) !== record ||
          record.abortController?.signal.aborted
        )
          return;
        try {
          await waitForMcpRetry(
            MCP_TOOLS_REFRESH_INITIAL_DELAY_MS * 2 ** (failures - 1),
            record.abortController?.signal,
          );
        } catch {
          return;
        } // 连接关闭或换代后，重试任务随 owner 取消。
      }
    }
  } finally {
    record.toolsRefresh = undefined;
  }
}

/**
 * server 主动通知。订阅类通知附上当前登记的 subscriberKey（宿主据此按会话拆分）；
 * tools/list_changed 标脏并在后台刷新该 server；没有端口时 SDK 默认丢弃。
 */
export function installNotificationHandlers(
  mcpState: McpState,
  client: McpClient,
  serverName: string,
): void {
  const setNotificationHandler = (client as unknown as { setNotificationHandler?: unknown })
    .setNotificationHandler;
  if (typeof setNotificationHandler !== "function") return;
  // SDK 2.x：第一个参数是通知方法名（spec 方法直接用字符串），schema 是可选的第二个参数。
  const typed = client as unknown as {
    setNotificationHandler(method: string, handler: (notification: unknown) => void): void;
  };
  typed.setNotificationHandler(MCP_NOTIFICATION_TOOLS_LIST_CHANGED, () => {
    const record = mcpState.records.get(serverName);
    // 按 client 身份核对来源：被替换的旧连接迟到的通知不能给同名新连接标脏。
    if (!record || record.client !== client) return;
    record.toolsStale = true;
    // 各 server 独立在后台刷新，下一次正常请求读快照时采用。
    void refreshTools(mcpState, serverName);
    mcpState.notifications?.onNotification({ kind: "toolListChanged", serverName });
  });
  typed.setNotificationHandler(MCP_NOTIFICATION_RESOURCES_UPDATED, (notification) => {
    const uri = (notification as { params?: { uri?: unknown } }).params?.uri;
    if (typeof uri !== "string") return;
    mcpState.notifications?.onNotification({
      kind: "resourceUpdated",
      serverName,
      uri,
      subscribers: mcpState.resourceSubscriptions.subscribers(serverName, uri),
    });
  });
  typed.setNotificationHandler(MCP_NOTIFICATION_RESOURCES_LIST_CHANGED, () => {
    mcpState.notifications?.onNotification({
      kind: "resourceListChanged",
      serverName,
      subscribers: mcpState.resourceSubscriptions.allSubscribers(serverName),
    });
  });
  typed.setNotificationHandler(MCP_NOTIFICATION_MESSAGE, (notification) => {
    const params = (notification as { params?: Record<string, unknown> }).params ?? {};
    mcpState.notifications?.onNotification({
      kind: "loggingMessage",
      serverName,
      level: typeof params.level === "string" ? params.level : "info",
      ...(typeof params.logger === "string" ? { logger: params.logger } : {}),
      data: params.data,
    });
  });
}

export async function close(mcpState: McpState): Promise<void> {
  mcpState.closed = true;
  const startedAt = Date.now();
  const serverCount = mcpState.records.size;
  for (const name of mcpState.records.keys()) {
    nextConnectionGeneration(mcpState, name);
  }
  await Promise.all(Array.from(mcpState.records.keys()).map((name) => closeRecord(mcpState, name)));
  mcpState.records.clear();
  mcpState.snapshotListeners.clear();
  mcpState.connectionDiagnosticByServer.clear();
  mcpState.logger?.info("MCP adapter closed", {
    durationMs: Date.now() - startedAt,
    event: "mcp.adapter.closed",
    serverCount,
    status: "completed",
  });
}

export async function closeRecord(
  mcpState: McpState,
  name: string,
  record: McpServerRecord | undefined = mcpState.records.get(name),
): Promise<void> {
  if (!record) return;
  record.abortController?.abort(new Error(`MCP server ${name} connection closed`));
  if (!record.client && !record.transport) return;
  await closeClientAndTransport(mcpState, name, record.client, record.transport);
}

export async function closeClientAndTransport(
  mcpState: McpState,
  name: string,
  client?: McpClient,
  transport?: McpTransport,
): Promise<void> {
  const startedAt = Date.now();
  const mcpTransportPid = getStdioTransportPid(transport);
  // 主动关闭前先摘掉 connection_lost 监听，避免正常回收被误报为意外断连。
  if (client) client.onclose = undefined;
  // MCP SDK close 只保证直接 stdio 子进程退出，npx/npm wrapper 拉起的 MCP server
  // 或 chrome-devtools-mcp watchdog 可能残留；这里先按进程树显式回收，再走 SDK close 清理协议状态。
  await terminateStdioProcessTree(mcpState, name, transport);

  try {
    await client?.close();
  } catch (error) {
    mcpState.logger?.debug("MCP client close failed", {
      error: error instanceof Error ? error.message : String(error),
      event: "mcp.client.close.failed",
      mcpServerName: name,
    });
  }

  try {
    await transport?.close();
  } catch (error) {
    mcpState.logger?.debug("MCP transport close failed", {
      error: error instanceof Error ? error.message : String(error),
      event: "mcp.transport.close.failed",
      mcpServerName: name,
    });
  }
  if (
    mcpState.connectionContext &&
    transport instanceof ProcessTreeStdioClientTransport &&
    !transport.processAlive
  ) {
    mcpState.processRegistry?.recordProcessClosed({
      connectionId: mcpState.connectionContext.mcpConnectionId,
    });
  }
  mcpState.logger?.info("MCP server closed", {
    ...mcpState.connectionContext,
    durationMs: Date.now() - startedAt,
    event: "mcp.server.closed",
    mcpServerName: name,
    ...(mcpTransportPid != null ? { mcpTransportPid } : {}),
    status: "completed",
  });
}

export async function terminateStdioProcessTree(
  mcpState: McpState,
  name: string,
  transport?: McpTransport,
): Promise<void> {
  const pid = getStdioTransportPid(transport);
  if (pid == null) return;

  try {
    await terminateMcpStdioProcessTree(pid);
  } catch (error) {
    mcpState.logger?.warn("MCP stdio process tree cleanup failed", {
      ...mcpState.connectionContext,
      error: error instanceof Error ? error.message : String(error),
      event: "mcp.stdio.process_tree_cleanup.failed",
      mcpServerName: name,
      mcpTransportPid: pid,
      pid,
      status: "failed",
    });
  }
}

export function onAppConnectionInvalidated(
  mcpState: McpState,
  name: string,
  listener: () => void,
): () => void {
  const listeners = mcpState.appConnectionListeners.get(name) ?? new Set();
  listeners.add(listener);
  mcpState.appConnectionListeners.set(name, listeners);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) mcpState.appConnectionListeners.delete(name);
  };
}

export async function waitForAppConnection(
  mcpState: McpState,
  name: string,
): Promise<{ identity: string; generation: number } | null> {
  const record = mcpState.records.get(name);
  if (!record) return null;
  const generation = mcpState.connectionGenerations.get(name) ?? 0;
  // 会话恢复先于 MCP 握手完成；复用已有连接任务，避免首次打开把 connecting 误判为失败。
  await record.connecting;
  return isCurrentConnection(mcpState, name, generation)
    ? appConnectionSnapshot(mcpState, name)
    : null;
}

export function appConnectionSnapshot(
  mcpState: McpState,
  name: string,
): { identity: string; generation: number } | null {
  const record = mcpState.records.get(name);
  if (!record?.client || record.status.status !== "connected") return null;
  // 只向宿主输出摘要；配置中的凭据不进入协议或日志。配置身份与连接复用使用同一个 key。
  return {
    identity: createHash("sha256")
      .update(
        JSON.stringify([
          process.platform,
          process.execPath,
          mcpState.workingDirectory ?? "",
          name,
          mcpConfigKey(record.config),
        ]),
      )
      .digest("hex"),
    generation: mcpState.connectionGenerations.get(name) ?? 0,
  };
}

export function nextConnectionGeneration(mcpState: McpState, name: string): number {
  const generation = (mcpState.connectionGenerations.get(name) ?? 0) + 1;
  mcpState.connectionGenerations.set(name, generation);
  // 回调可能增删监听器，本次通知必须固定接收者。
  for (const listener of Array.from(mcpState.appConnectionListeners.get(name) ?? [])) listener();
  return generation;
}

export function isCurrentConnection(mcpState: McpState, name: string, generation: number): boolean {
  return mcpState.connectionGenerations.get(name) === generation;
}

/** discovery 与目录刷新共用提交：先验证来源，再一次写入状态、目录和任务槽，最后通知。 */
export function commitConnected(
  mcpState: McpState,
  name: string,
  record: McpServerRecord,
  client: McpClient,
  tools: McpToolDescriptor[],
  status: McpServerStatus,
): boolean {
  if (
    mcpState.records.get(name) !== record ||
    record.client !== client ||
    record.abortController?.signal.aborted ||
    status.status !== "connected"
  )
    return false;
  record.status = { ...status, toolCount: tools.length };
  record.tools = tools;
  record.toolsVersion = ++mcpState.toolsVersionCounter;
  record.connecting = undefined;
  notifySnapshot(mcpState);
  return true;
}

/** 终态与目录一次写入；迟到任务只能结束自己的记录。 */
export function commitUnavailable(
  mcpState: McpState,
  name: string,
  record: McpServerRecord,
  status: McpServerStatus,
): void {
  if (mcpState.records.get(name) !== record) return;
  record.status = status;
  // 修复原因：授权未完成就结束、内建 server 超过重启上限时，修复前清空目录，工具离开模型视图，
  // 执行准入的重连没有入口。这两种保留目录，下一次执行准入重连；其他失败仍清空。
  if (!retainsCatalog(record.config, status)) {
    record.tools = [];
    record.toolsVersion = undefined;
  }
  record.connecting = undefined;
  notifySnapshot(mcpState);
}

export function updateCurrentRecord(
  mcpState: McpState,
  name: string,
  generation: number,
  patch: Partial<Pick<McpServerRecord, "client" | "transport">>,
): void {
  if (!isCurrentConnection(mcpState, name, generation)) return;
  const record = mcpState.records.get(name);
  if (!record) return;
  Object.assign(record, patch);
}

export function updateCurrentRecordStatus(
  mcpState: McpState,
  name: string,
  generation: number,
  patch: Partial<McpServerStatus>,
): void {
  if (!isCurrentConnection(mcpState, name, generation)) return;
  const record = mcpState.records.get(name);
  if (!record) return;
  record.status = {
    ...record.status,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  notifySnapshot(mcpState);
}

export function createStatus(
  config: McpServerConfig,
  status: McpServerStatus["status"],
  extra: {
    authorization?: McpServerStatus["authorization"];
    error?: string;
    errorCode?: string;
    failureKind?: McpServerStatus["failureKind"];
    protocolEra?: McpServerStatus["protocolEra"];
    serverRequestId?: string;
    toolCount?: number;
  } = {},
): McpServerStatus {
  return {
    status,
    transport: config.type,
    toolCount: extra.toolCount ?? 0,
    updatedAt: new Date().toISOString(),
    authorization: extra.authorization,
    error: extra.error,
    errorCode: extra.errorCode,
    failureKind: extra.failureKind,
    protocolEra: extra.protocolEra,
    serverRequestId: extra.serverRequestId,
  };
}
