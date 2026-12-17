const LING_PROCESS_PREFIX = "ling";
const MAX_PROCESS_NAME_SEGMENT_LENGTH = 24;

function sanitizeProcessNameSegment(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }

  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!normalized) {
    return null;
  }

  return normalized.slice(0, MAX_PROCESS_NAME_SEGMENT_LENGTH);
}

function joinLingProcessName(...segments: Array<string | null | undefined>): string {
  const sanitizedSegments = segments
    .map((segment) => sanitizeProcessNameSegment(segment))
    .filter((segment): segment is string => Boolean(segment));
  return [LING_PROCESS_PREFIX, ...sanitizedSegments].join("-");
}

function pickWorkspaceTag(workspacePath: string | null | undefined): string | undefined {
  const trimmedPath = workspacePath?.trim();
  if (!trimmedPath) {
    return undefined;
  }

  const parts = trimmedPath.split(/[\\/]+/).filter(Boolean);
  return parts.at(-1) ?? trimmedPath;
}

export function formatLingMainProcessName(): string {
  return joinLingProcessName("main");
}

export function formatLingGpuProcessName(): string {
  return joinLingProcessName("gpu");
}

export function formatLingHostProcessName(label?: string): string {
  return joinLingProcessName("host", label);
}

export function formatLingRendererProcessName(windowTitle?: string): string {
  const normalizedTitle = windowTitle?.trim();
  if (!normalizedTitle || normalizedTitle === "Ling") {
    return joinLingProcessName("renderer", "main");
  }

  if (normalizedTitle === "Resource Manager") {
    return joinLingProcessName("renderer", "resource-manager");
  }

  const remoteWindowPrefix = "Ling - ";
  if (normalizedTitle.startsWith(remoteWindowPrefix)) {
    return joinLingProcessName(
      "renderer",
      "remote",
      normalizedTitle.slice(remoteWindowPrefix.length),
    );
  }

  return joinLingProcessName("renderer", normalizedTitle);
}

export function formatLingAgentProcessName(provider: string, workspacePath?: string): string {
  return joinLingProcessName("agent", provider, pickWorkspaceTag(workspacePath));
}

export function formatLingUtilityProcessName(name?: string, type = "utility"): string {
  return joinLingProcessName(type, name);
}
