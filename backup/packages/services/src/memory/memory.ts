import { ServiceChannels } from "@ling/shared";
import type { PiMemoryEntry, PiMemoryScope } from "@ling/shared/pi-memory";
import { createServiceDescriptor } from "../descriptors.js";

export interface MemoryProject {
  workspacePath: string;
  workspaceIdentity?: string;
}
export interface MemoryCatalog {
  scopes: PiMemoryScope[];
  entries: PiMemoryEntry[];
}
export interface IMemoryService {
  list(params: { projects: readonly MemoryProject[] }): Promise<MemoryCatalog>;
  add(params: { target: PiMemoryScope; text: string }): Promise<void>;
  remove(params: { scope: string; id: string }): Promise<void>;
}
export const IMemoryService = createServiceDescriptor<IMemoryService>(ServiceChannels.Memory);
