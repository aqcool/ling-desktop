import { isTrustedImageUrl } from "@/lib/trustedImageUrl.js";

export function resolvePluginIconSource(
  _pluginId: string | undefined,
  icon?: string,
): string | undefined {
  return isTrustedImageUrl(icon) ? icon : undefined;
}

export function isTrustedPluginIconSource(icon: string | undefined): icon is string {
  return isTrustedImageUrl(icon);
}
