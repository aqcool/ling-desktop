import type { AgentRuntimeInternal } from "./internal.js";
import type { RegularTurnLoopState } from "./methods/turn-loop-state.js";
import { runDesktopTurn } from "./methods/desktop-turn.js";
export * as catalog from "../tool/handlers/index.js";

export async function runSessionTurn(runtime: AgentRuntimeInternal, state: RegularTurnLoopState) {
  if (runtime.runDesktopSession) return runDesktopTurn(runtime, state);
  const { runRegularTurnLoop } = await import("./methods/turn-loop.js");
  return runRegularTurnLoop.call(runtime, state);
}
