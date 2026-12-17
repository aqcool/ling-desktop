import { ServiceChannels, type McpDataSyncPayload } from "@ling/shared";
import type { IDataSyncCategoryService } from "../data-sync/contract.js";
import { createServiceDescriptor } from "../descriptors.js";

export interface PiMcpTarget {
  scope: "user" | "workspace";
  workspacePath?: string;
  workspaceIdentity?: string;
  remoteSessionId?: string;
}
export interface PiMcpSettings {
  path: string;
  trusted: boolean;
  servers: Record<string, Record<string, unknown>>;
}
export type PiMcpChange = { name: string; expected?: Record<string, unknown> } & (
  | { action: "save"; config: Record<string, unknown> }
  | { action: "delete" }
  | { action: "toggle"; enabled: boolean }
);
export interface IMcpSyncService extends IDataSyncCategoryService<McpDataSyncPayload> {
  readPiMcp(target: PiMcpTarget): Promise<PiMcpSettings>;
  updatePiMcp(target: PiMcpTarget, change: PiMcpChange): Promise<PiMcpSettings>;
  testPiMcp(
    target: PiMcpTarget,
    name: string,
    expected: Record<string, unknown>,
  ): Promise<{ name: string; description?: string }[]>;
}
export const IMcpSyncService = createServiceDescriptor<IMcpSyncService>(ServiceChannels.McpSync);
