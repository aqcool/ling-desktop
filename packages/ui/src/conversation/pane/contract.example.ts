import type { SessionPaneProps } from "./contract.js";
export function isDraftPane(props: SessionPaneProps) {
  return props.sessionId === null;
}
