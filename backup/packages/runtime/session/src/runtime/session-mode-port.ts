import type { SessionModePort } from "./deps.js";
import type { SessionContext } from "./internal.js";
import { readRuntimeExecutionState } from "./execution-state.js";

export function createRuntimeSessionModePort(runtime: SessionContext): SessionModePort {
  return {
    supportsPermissionFullAccess: () => Boolean(runtime.sessionStore?.commitPermissionFullAccess),
    getMode: () => runtime.config.mode ?? "build",
    isPlanEnabled: () => readRuntimeExecutionState(runtime).planEnabled,
  };
}
