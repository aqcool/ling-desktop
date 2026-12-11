import type { DesktopSession } from "./contract.js";

export function runTurn(run: DesktopSession, input: Parameters<DesktopSession>[0]) {
  return run(input);
}
