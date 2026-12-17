import { basename } from "node:path";
import { filterSubagentChildToolNames } from "./tool-policy.js";
import type { AgentProfile } from "@ling/shared";
export { parseAgentProfileFromMarkdown } from "@ling/shared";
export type {
  AgentProfile,
  AgentPermissionMode,
  AgentProfileSource,
  AgentMemoryScope,
  AgentProfileParseDiagnostic,
  AgentProfileLoadResult,
} from "@ling/shared";

export function normalizeAgentProfiles(profiles: readonly AgentProfile[]): AgentProfile[] {
  const active = new Map<string, AgentProfile>();
  for (const profile of profiles) {
    active.set(profile.name, profile);
  }
  return Array.from(active.values());
}

export function formatAgentProfilesForPrompt(profiles: readonly AgentProfile[]): string | null {
  const active = normalizeAgentProfiles(profiles);
  if (active.length === 0) return null;

  return [
    "Available agent types and the tools they have access to:",
    ...active.map((profile) => formatAgentProfileForPrompt(profile)),
  ].join("\n");
}

export function formatAgentProfileForPrompt(profile: Readonly<AgentProfile>): string {
  const tools = profile.tools
    ? filterSubagentChildToolNames(profile.tools, profile.disallowedTools)
    : undefined;
  const toolText = typeof tools === "string" ? tools : tools?.join(", ");
  return `- ${profile.name}: ${profile.description}${toolText ? ` (Tools: ${toolText})` : ""}`;
}

export function agentProfileDisplayName(profile: AgentProfile): string {
  return profile.path ? `${profile.name} (${basename(profile.path)})` : profile.name;
}
