import { DEFAULT_LING_ENDPOINT_ORIGIN } from "./lingEndpoint.js";

export const LING_SOURCE_HEADERS = {
  "User-Agent": "Ling/unknown",
  "HTTP-Referer": DEFAULT_LING_ENDPOINT_ORIGIN,
  "X-Title": "Z Code@electron",
} as const;

export interface BuildLingSourceHeadersFromContextOptions {
  appVersion?: string;
  arch?: string;
  clientLanguage?: string;
  clientTimezone?: string;
  deviceMid?: string;
  endpointOrigin?: string;
  osVersion?: string;
  platform?: string;
  releaseChannel?: string;
  sourceTitle?: string;
}

export function normalizeLingSourceHeaderValue(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed || !/^[\x20-\x7e]+$/.test(trimmed)) {
    return undefined;
  }
  return trimmed;
}

export function buildLingSourceHeadersFromContext(
  options: BuildLingSourceHeadersFromContextOptions = {},
): Record<string, string> {
  const appVersion = normalizeLingSourceHeaderValue(options.appVersion);
  const arch = normalizeLingSourceHeaderValue(options.arch);
  const clientLanguage = normalizeLingSourceHeaderValue(options.clientLanguage) ?? "unknown";
  const clientTimezone = normalizeLingSourceHeaderValue(options.clientTimezone) ?? "unknown";
  const deviceMid = normalizeLingSourceHeaderValue(options.deviceMid);
  const endpointOrigin =
    normalizeLingSourceHeaderValue(options.endpointOrigin) ?? DEFAULT_LING_ENDPOINT_ORIGIN;
  const osVersion = normalizeLingSourceHeaderValue(options.osVersion);
  const platform = normalizeLingSourceHeaderValue(options.platform);
  const releaseChannel = normalizeLingSourceHeaderValue(options.releaseChannel);
  const sourceTitle = normalizeLingSourceHeaderValue(options.sourceTitle) ?? "electron";

  return {
    ...LING_SOURCE_HEADERS,
    "HTTP-Referer": endpointOrigin,
    "User-Agent": `Ling/${appVersion ?? "unknown"}`,
    ...(appVersion ? { "X-Ling-App-Version": appVersion } : {}),
    "X-Title": `Z Code@${sourceTitle}`,
    ...(platform && arch ? { "X-Platform": `${platform}-${arch}` } : {}),
    ...(releaseChannel ? { "X-Release-Channel": releaseChannel } : {}),
    "X-Client-Language": clientLanguage,
    "X-Client-Timezone": clientTimezone,
    ...(platform ? { "X-Os-Category": normalizeOsCategory(platform) } : {}),
    ...(osVersion ? { "X-Os-Version": osVersion } : {}),
    ...(deviceMid ? { "X-Device-Mid": deviceMid } : {}),
  };
}

function normalizeOsCategory(platform: string): string {
  switch (platform) {
    case "darwin":
      return "macos";
    case "win32":
      return "windows";
    default:
      return "linux";
  }
}
