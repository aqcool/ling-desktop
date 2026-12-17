import type { LingEnv } from "./env.js";

export const DEFAULT_LING_ENDPOINT_ORIGIN = "https://ling.app";
export const TEST_LING_ENDPOINT_ORIGIN = "https://ling.app";

export interface LingEndpointUrls {
  origin: string;
  apiBaseUrl: string;
  remoteUrl: string;
  webRemoteCallbackUrl: string;
  webShareCallbackUrl: string;
  relayWsUrl: string;
}

export interface RuntimeLingEndpointEnv {
  [key: string]: string | undefined;
  LING_ENV?: string;
  LING_BASE_URL?: string;
  LING_ENDPOINT_ORIGIN?: string;
  LING_TEST_BASE_URL?: string;
  LING_PRODUCTION_BASE_URL?: string;
}

function readRuntimeEnvValue(
  env: Record<string, string | undefined>,
  key: string,
): string | undefined {
  const value = env[key]?.trim();
  return value ? value : undefined;
}

export function normalizeLingEndpointOrigin(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error("Ling endpoint origin is empty");
  }

  const parsed = new URL(trimmed);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Ling endpoint origin must use http or https");
  }
  return parsed.origin;
}

export function resolveLingEndpointOrigin(options?: {
  env?: LingEnv;
  envBaseOrigin?: string | null;
  overrideOrigin?: string | null;
}): string {
  const env = options?.env ?? "test";
  const envBaseOrigin = options?.envBaseOrigin?.trim();
  if (env === "production") {
    return envBaseOrigin
      ? normalizeLingEndpointOrigin(envBaseOrigin)
      : DEFAULT_LING_ENDPOINT_ORIGIN;
  }

  const overrideOrigin = options?.overrideOrigin?.trim();
  if (overrideOrigin) {
    return normalizeLingEndpointOrigin(overrideOrigin);
  }

  return envBaseOrigin ? normalizeLingEndpointOrigin(envBaseOrigin) : TEST_LING_ENDPOINT_ORIGIN;
}

export function resolveRuntimeLingEnv(env: RuntimeLingEndpointEnv = {}): LingEnv {
  // 独立 CLI / 服务测试未注入 LING_ENV 时默认生产域；桌面测试包会显式下发 LING_ENV=test。
  return env.LING_ENV?.trim().toLowerCase() === "test" ? "test" : "production";
}

export function resolveRuntimeLingEndpointOrigin(
  env: RuntimeLingEndpointEnv = {},
  options?: { overrideOrigin?: string | null },
): string {
  const lingEnv = resolveRuntimeLingEnv(env);
  const scopedBaseOrigin =
    lingEnv === "production"
      ? readRuntimeEnvValue(env, "LING_PRODUCTION_BASE_URL")
      : readRuntimeEnvValue(env, "LING_TEST_BASE_URL");

  return resolveLingEndpointOrigin({
    env: lingEnv,
    envBaseOrigin:
      readRuntimeEnvValue(env, "LING_BASE_URL") ??
      readRuntimeEnvValue(env, "LING_ENDPOINT_ORIGIN") ??
      scopedBaseOrigin,
    overrideOrigin: options?.overrideOrigin,
  });
}

export function buildRuntimeLingEndpointUrls(env: RuntimeLingEndpointEnv = {}): LingEndpointUrls {
  return buildLingEndpointUrls(resolveRuntimeLingEndpointOrigin(env));
}

export function buildRuntimeLingApiUrl(env: RuntimeLingEndpointEnv = {}, path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${resolveRuntimeLingEndpointOrigin(env)}${normalizedPath}`;
}

export function resolveWebRemoteControlRelayWsUrl(options?: {
  endpointOrigin?: string | null | undefined;
  overrideUrl?: string | null | undefined;
}): string {
  const overrideUrl = options?.overrideUrl?.trim();
  if (overrideUrl) {
    return overrideUrl;
  }

  const origin = new URL(
    normalizeLingEndpointOrigin(options?.endpointOrigin?.trim() || DEFAULT_LING_ENDPOINT_ORIGIN),
  );
  origin.protocol = origin.protocol === "https:" ? "wss:" : "ws:";
  origin.pathname = "/api/v1/remote/ws2";
  return origin.toString();
}

export function buildLingEndpointUrls(origin: string): LingEndpointUrls {
  const normalizedOrigin = normalizeLingEndpointOrigin(origin);
  const parsed = new URL(normalizedOrigin);
  const wsProtocol = parsed.protocol === "https:" ? "wss:" : "ws:";
  const wsOrigin = `${wsProtocol}//${parsed.host}`;
  return {
    origin: normalizedOrigin,
    apiBaseUrl: `${normalizedOrigin}/api/v1`,
    remoteUrl: `${normalizedOrigin}/remote/v4`,
    webRemoteCallbackUrl: `${normalizedOrigin}/remote/v4`,
    webShareCallbackUrl: `${normalizedOrigin}/cn/share/callback`,
    relayWsUrl: `${wsOrigin}/api/v1/remote/ws2`,
  };
}

export function rewriteLingEndpointUrl(input: string | URL, endpointOrigin: string): string | URL {
  const originalUrl = typeof input === "string" ? input : input.toString();
  let parsed: URL;
  try {
    parsed = new URL(originalUrl);
  } catch {
    return input;
  }
  const sourceOrigin = DEFAULT_LING_ENDPOINT_ORIGIN;
  if (parsed.origin !== sourceOrigin) {
    return input;
  }

  const targetOrigin = normalizeLingEndpointOrigin(endpointOrigin);
  if (targetOrigin === sourceOrigin) {
    return input;
  }

  const target = new URL(targetOrigin);
  target.pathname = parsed.pathname;
  target.search = parsed.search;
  target.hash = parsed.hash;
  return target.toString();
}
