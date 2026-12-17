import { ServiceChannels, type Hook } from "@ling/shared";
import { createServiceDescriptor } from "../descriptors.js";

interface HookTarget {
  workspaceIdentity?: string;
  workspacePath: string;
  scope?: "user" | "project";
}
export interface IHooksService {
  loadHooks(params: HookTarget): Promise<{ hooks: Hook[]; revision: string; trusted: boolean }>;
  saveHooks(params: HookTarget & { hooks: Hook[]; revision: string }): Promise<void>;
}
export const IHooksService = createServiceDescriptor<IHooksService>(ServiceChannels.Hooks);
