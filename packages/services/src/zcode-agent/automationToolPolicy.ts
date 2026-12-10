export const AUTOMATION_MUTATION_TOOL_NAMES = ["CronCreate", "CronUpdate", "CronDelete"] as const;

export function mergeAutomationMutationToolDenylist(
  current: readonly string[] | undefined,
): string[] {
  const merged = new Set(current);
  for (const toolName of AUTOMATION_MUTATION_TOOL_NAMES) {
    merged.add(toolName);
  }
  return [...merged];
}

// 给旧版调用保留防御性限制，闲时派发会在 CLI 入队前被拒绝。
export const OFF_PEAK_MUTATION_TOOL_NAMES = ["OffPeakCreate"] as const;
