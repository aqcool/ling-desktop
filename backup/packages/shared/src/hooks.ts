import type { SettingsDirectoryLocation } from "./settings-source.js";
import type { PiHook } from "./pi-resources.js";
export type HookEvent = PiHook["event"];
export type HookType = PiHook["type"];
export interface Hook extends PiHook {
  editable?: boolean;
  location?: SettingsDirectoryLocation;
}
export interface HookConfig extends Omit<PiHook, "id" | "enabled"> {
  enabled?: boolean;
  storageLevel?: "user" | "project";
}
