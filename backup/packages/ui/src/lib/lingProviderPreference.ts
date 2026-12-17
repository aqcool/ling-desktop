import { LING_AGENT_PROVIDER } from "@ling/shared";

export function persistLastSelectedAgentProvider() {
  if (typeof window === "undefined") return;
  let storage: Storage;
  try {
    storage = window.localStorage;
  } catch {
    return;
  }
  storage?.setItem("ling-last-agent-provider", LING_AGENT_PROVIDER);
}
