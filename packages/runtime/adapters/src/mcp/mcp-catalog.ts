import type {
  McpConnectionSnapshot,
  McpConnectOptions,
  McpServerConfig,
  McpServerStatus,
  McpServerToolSnapshot,
  McpToolDescriptor,
  McpWaitForServerOptions,
} from "@ling/contracts";
import { mcpConfigKey } from "@ling/contracts";
import { McpTimeoutError, withTimeout } from "./timeout.js";
import { McpState } from "./mcp-state.js";
import {
  waitForSharedConnection,
  startConnection,
  invalidateConnection,
} from "./mcp-connections.js";
import {
  type McpServerRecord,
  MCP_PING_TIMEOUT_MS,
  DEFAULT_MCP_TIMEOUT_MS,
  isPeerAnsweredError,
  retainsCatalog,
} from "./mcp-shared.js";
import {
  nextConnectionGeneration,
  createStatus,
  notifySnapshot,
  closeRecord,
  closeClientAndTransport,
} from "./mcp-lifecycle.js";
import { connectionTask } from "./mcp-resources.js";
import { watchAuthorizationLink } from "./mcp-authorization.js";

export function onSnapshotChanged(mcpState: McpState, listener: () => void): () => void {
  mcpState.snapshotListeners.add(listener);
  return () => {
    mcpState.snapshotListeners.delete(listener);
  };
}

export async function connectConfiguredServers(
  mcpState: McpState,
  servers: Record<string, McpServerConfig>,
  options: McpConnectOptions = {},
): Promise<McpConnectionSnapshot> {
  const startedAt = Date.now();
  const serverNames = Object.keys(servers);
  mcpState.logger?.info("MCP configured servers connection started", {
    event: "mcp.configured_servers.connect.started",
    serverCount: serverNames.length,
    serverNames,
    status: "started",
  });
  const configuredNames = new Set(Object.keys(servers));
  // 先同步撤下旧记录并登记全部新记录，不能让新配置读取或缓存旧目录。
  const disconnecting = Array.from(mcpState.records.keys())
    .filter((name) => !configuredNames.has(name))
    .map((name) => disconnectServer(mcpState, name));
  const connecting = Object.entries(servers).map(([name, config]) =>
    connectServer(mcpState, name, config, options),
  );
  await Promise.all([...disconnecting, ...connecting]);

  const statuses = await status(mcpState);
  const tools = await listTools(mcpState);
  const statusCounts = Object.values(statuses).reduce<Record<string, number>>((counts, status) => {
    counts[status.status] = (counts[status.status] ?? 0) + 1;
    return counts;
  }, {});
  mcpState.logger?.info("MCP configured servers connection completed", {
    durationMs: Date.now() - startedAt,
    event: "mcp.configured_servers.connect.completed",
    serverCount: serverNames.length,
    status: "completed",
    statusCounts,
    toolCount: tools.length,
  });
  return {
    statuses,
    tools,
  };
}

export async function connectServer(
  mcpState: McpState,
  name: string,
  config: McpServerConfig,
  options: McpConnectOptions = {},
): Promise<McpServerStatus> {
  const existing = mcpState.records.get(name);
  // 相同配置只复用当前记录；显式断开后的记录不再代表这份配置，需要重新连接。
  if (
    existing &&
    existing.status.status !== "disconnected" &&
    mcpConfigKey(existing.config) === mcpConfigKey(config)
  ) {
    return options.revalidate
      ? revalidateConnection(mcpState, name, existing, options)
      : waitForSharedConnection(mcpState, name, existing, options);
  }
  return startConnection(mcpState, name, config, options);
}

export async function revalidateConnection(
  mcpState: McpState,
  name: string,
  record: McpServerRecord,
  options: McpConnectOptions,
): Promise<McpServerStatus> {
  const state = record.status.status;
  // 进行中的连接/恢复/授权只报告当前状态，重复刷新不能替换已有任务。
  if (state === "connecting" || state === "disabled" || state === "untrusted") {
    return record.status;
  }
  if (state === "connected") {
    // 探测无副作用；caller 取消只结束自己的等待，探测结果仍由失效入口处理。
    const alive = await withTimeout(
      pingServer(mcpState, name),
      undefined,
      "MCP server revalidation cancelled",
      options.signal,
    ).catch(() => undefined);
    if (alive !== false) return mcpState.records.get(name)?.status ?? record.status;
  }
  const current = mcpState.records.get(name);
  // 远程探测失败已由失效入口换成恢复记录：报告当前状态，不替换恢复，也不等它结束。
  if (current !== record) return current?.status ?? record.status;
  return startConnection(mcpState, name, record.config, { ...options, revalidate: false });
}

export async function disconnectServer(
  mcpState: McpState,
  name: string,
): Promise<McpServerStatus | undefined> {
  const record = mcpState.records.get(name);
  if (!record) return undefined;

  nextConnectionGeneration(mcpState, name);
  const status = createStatus(record.config, "disconnected");
  mcpState.records.set(name, {
    config: record.config,
    status,
    tools: [],
  });
  notifySnapshot(mcpState);
  // 关闭只操作旧记录对象；迟到完成不能覆盖随后建立的新连接。
  await closeRecord(mcpState, name, record);
  return status;
}

export async function status(mcpState: McpState): Promise<Record<string, McpServerStatus>> {
  return Object.fromEntries(
    Object.entries(getToolSnapshot(mcpState)).map(([name, record]) => [name, record.status]),
  );
}

export async function pingServer(
  mcpState: McpState,
  name: string,
  options: { timeoutMs?: number } = {},
): Promise<boolean> {
  const record = mcpState.records.get(name);
  if (!record?.client || record.status.status !== "connected") {
    return false;
  }
  const timeoutMs = Math.min(
    options.timeoutMs ?? MCP_PING_TIMEOUT_MS,
    record.config.timeoutMs ?? DEFAULT_MCP_TIMEOUT_MS,
  );
  const generation = mcpState.connectionGenerations.get(name) ?? 0;
  try {
    await record.client.ping({ timeout: timeoutMs });
    return true;
  } catch (error) {
    // server 回了 JSON-RPC 错误（例如未实现 ping）说明连接本身是活的，不能据此拆连接。
    if (isPeerAnsweredError(error)) {
      return true;
    }
    // 探测失败与 transport 断连共用失效入口：远程保留 pending 目录进入恢复，stdio 进入 failed。
    // 修复前 stdio 只把状态改成 disconnected，既不关闭仍在运行的进程，也不发布终态。
    const { client, transport } = record;
    if (invalidateConnection(mcpState, name, generation, client) && record.config.type === "stdio")
      void closeClientAndTransport(mcpState, name, client, transport);
    mcpState.logger?.warn("MCP server ping failed", {
      ...mcpState.connectionContext,
      error: error instanceof Error ? error.message : String(error),
      event: "mcp.server.ping.failed",
      mcpServerName: name,
      status: "failed",
      transport: record.config.type,
    });
    return false;
  }
}

export async function listTools(mcpState: McpState): Promise<McpToolDescriptor[]> {
  // 只读当前快照：标脏的 server 由后台刷新推进，调用方不能被刷新退避拖住。
  return Object.values(getToolSnapshot(mcpState)).flatMap((record) => record.tools ?? []);
}

export function getToolSnapshot(mcpState: McpState): Record<string, McpServerToolSnapshot> {
  const snapshot: Record<string, McpServerToolSnapshot> = {};
  for (const [name, record] of mcpState.records) {
    // 只读内存，不发起 I/O：标脏的 server 由 list_changed 通知触发刷新，本次仍返回旧列表。
    // 保留目录的不可用记录（见 retainsCatalog）快照照常输出。
    const retainsTools =
      ["connected", "connecting"].includes(record.status.status) ||
      retainsCatalog(record.config, record.status);
    snapshot[name] = {
      status: { ...record.status },
      ...(record.toolsVersion === undefined || !retainsTools
        ? {}
        : { tools: [...record.tools], toolsVersion: String(record.toolsVersion) }),
    };
  }
  return snapshot;
}

export async function waitForServer(
  mcpState: McpState,
  name: string,
  options: McpWaitForServerOptions,
): Promise<{ timedOut: boolean }> {
  options.signal?.throwIfAborted();
  // 修复原因：MCP App 打开也传 reconnect，过去会走授权失败重连并发起交互授权；授权只挂在执行准入上。
  const connecting = options.reconnect
    ? (connectionTask(mcpState, name) ??
      (options.reauthorize ? reconnectAfterAuthorizationFailure(mcpState, name) : undefined))
    : mcpState.records.get(name)?.connecting;
  const record = mcpState.records.get(name);
  if (!connecting || record?.status.authorization) return { timedOut: false };
  const authorization = watchAuthorizationLink(mcpState, name);
  try {
    // 复用同一个启动 Promise；成功、失败或转为授权 pending 都代表"本次等待结束"，结果由调用方读快照。
    await withTimeout(
      Promise.race([
        connecting.then(
          () => undefined,
          () => undefined,
        ),
        authorization.published,
      ]),
      options.timeoutMs,
      `MCP server ${name} startup wait timed out after ${options.timeoutMs}ms`,
      options.signal,
    );
    return { timedOut: false };
  } catch (error) {
    if (error instanceof McpTimeoutError) return { timedOut: true };
    throw error;
  } finally {
    authorization.dispose();
  }
}

/**
 * 授权未完成就结束（到期、失败）的记录保留了目录；执行准入时按普通连接重连一次，单飞靠 record.connecting。
 * 修复前这种状态没有任何重连入口，server 永久停在 needs-auth。期间已在别处完成授权就用最新凭据直接连上；
 * 仍需授权则发起交互授权，链接发布后等待方立即结束。只在执行准入（reauthorize）时触发，MCP App 打开不触发。
 */
export function reconnectAfterAuthorizationFailure(
  mcpState: McpState,
  name: string,
): Promise<McpServerStatus> | undefined {
  const record = mcpState.records.get(name);
  if (
    !record ||
    record.connecting ||
    record.status.failureKind !== "oauth_authorization_failed" ||
    record.toolsVersion === undefined
  )
    return undefined;
  return startConnection(mcpState, name, record.config, {}, { retainTools: true });
}
