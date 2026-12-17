import { LING_VERSION } from "@ling/shared";

declare const __LING_REMOTE_CDN_RELEASE_ROOTS__: readonly string[] | undefined;

export function resolveRemoteCdnBaseUrls(options: { overrideBaseUrl?: string } = {}): string[] {
  const override = options.overrideBaseUrl?.trim();
  if (override) return [override.replace(/\/+$/, "")];
  // 未配置发布源时只接受本地发行包，避免默认访问旧服务。
  if (typeof __LING_REMOTE_CDN_RELEASE_ROOTS__ === "undefined") return [];
  return __LING_REMOTE_CDN_RELEASE_ROOTS__.map((root) => root + "/" + LING_VERSION);
}
