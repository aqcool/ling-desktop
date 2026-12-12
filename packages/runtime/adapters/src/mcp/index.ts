import type { McpPort } from "@ling/contracts";
import { createMcpConnectionPool, type McpConnectionPool } from "./pool.js";

import { type CreateMcpAdapterOptions } from "./mcp-shared.js";
import { McpState } from "./mcp-state.js";
import {
  onSnapshotChanged,
  connectConfiguredServers,
  connectServer,
  disconnectServer,
  status,
  pingServer,
  listTools,
  getToolSnapshot,
  waitForServer,
} from "./mcp-catalog.js";
import {
  listResources,
  listResourceTemplates,
  subscribeResource,
  unsubscribeResource,
  unsubscribeResourcesBySubscriber,
  resourceSubscriptionCounts,
  readResource,
} from "./mcp-resources.js";
import { callTool } from "./mcp-tools.js";
import {
  close,
  onAppConnectionInvalidated,
  waitForAppConnection,
  appConnectionSnapshot,
} from "./mcp-lifecycle.js";

export function createMcpAdapter(options: CreateMcpAdapterOptions = {}): McpPort {
  const state = new McpState(options);
  const adapter = {
    onSnapshotChanged: onSnapshotChanged.bind(null, state),
    connectConfiguredServers: connectConfiguredServers.bind(null, state),
    connectServer: connectServer.bind(null, state),
    disconnectServer: disconnectServer.bind(null, state),
    status: status.bind(null, state),
    pingServer: pingServer.bind(null, state),
    listTools: listTools.bind(null, state),
    getToolSnapshot: getToolSnapshot.bind(null, state),
    waitForServer: waitForServer.bind(null, state),
    listResources: listResources.bind(null, state),
    listResourceTemplates: listResourceTemplates.bind(null, state),
    subscribeResource: subscribeResource.bind(null, state),
    unsubscribeResource: unsubscribeResource.bind(null, state),
    unsubscribeResourcesBySubscriber: unsubscribeResourcesBySubscriber.bind(null, state),
    resourceSubscriptionCounts: resourceSubscriptionCounts.bind(null, state),
    callTool: callTool.bind(null, state),
    readResource: readResource.bind(null, state),
    close: close.bind(null, state),
    onAppConnectionInvalidated: onAppConnectionInvalidated.bind(null, state),
    waitForAppConnection: waitForAppConnection.bind(null, state),
    appConnectionSnapshot: appConnectionSnapshot.bind(null, state),
  };
  return adapter;
}

export function createMcpAdapterConnectionPool(
  options: CreateMcpAdapterOptions = {},
): McpConnectionPool {
  return createMcpConnectionPool({
    logger: options.logger,
    processRegistry: options.processRegistry,
    createAdapter: ({ connectionContext, workingDirectory, workspaceKey }) =>
      createMcpAdapter({
        ...options,
        connectionContext,
        workingDirectory: workingDirectory ?? options.workingDirectory,
        ...(workspaceKey ? { workspaceKey } : {}),
      }),
  });
}

export {
  createMcpConnectionPool,
  type McpConnectionPool,
  type McpConnectionPoolOptions,
} from "./pool.js";

export {
  createMcpNodeFallbackProvider,
  type CreateMcpNodeFallbackProviderOptions,
  type McpNodeFallback,
  type McpNodeFallbackProvider,
} from "./node-fallback.js";

export {
  createMcpProcessRegistry,
  resolvePluginName,
  type McpProcessRegistry,
  type McpTrackedProcess,
} from "./process-registry.js";

export {
  createInMemoryMcpToolCatalog,
  type InMemoryMcpToolCatalogOptions,
} from "./tool-catalog-cache.js";

export {
  createDynamicMcpConfigSource,
  createMcpConfigSourceRegistry,
  type McpConfigSourceRegistry,
  type McpConfigurationSourceOptions,
} from "./config-source.js";
export {
  type CreateMcpAdapterOptions,
  MCP_NOTIFICATION_TOOLS_LIST_CHANGED,
  MCP_NOTIFICATION_RESOURCES_UPDATED,
  MCP_NOTIFICATION_RESOURCES_LIST_CHANGED,
  MCP_NOTIFICATION_MESSAGE,
} from "./mcp-shared.js";
