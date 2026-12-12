import {
  buildRuntimeLingEndpointUrls,
  LING_ENV,
  type RuntimeLingEndpointEnv,
} from "@ling/shared";

interface RendererImportMetaEnv {
  VITE_LING_BASE_URL?: string;
  VITE_LING_ENDPOINT_ORIGIN?: string;
}

function readRendererImportMetaEnv(): RendererImportMetaEnv {
  return ((import.meta as ImportMeta & { env?: RendererImportMetaEnv }).env ??
    {}) as RendererImportMetaEnv;
}

export function createRendererLingEndpointEnv(
  env: RendererImportMetaEnv = readRendererImportMetaEnv(),
): RuntimeLingEndpointEnv {
  return {
    LING_ENV,
    // UI 侧的 ling-plan 占位 provider 以前只看 LING_ENV，
    // 没有消费 Vite 注入的 base url，导致自定义测试域名时 renderer 和 host/service 可能不一致。
    LING_BASE_URL: env.VITE_LING_BASE_URL,
    LING_ENDPOINT_ORIGIN: env.VITE_LING_ENDPOINT_ORIGIN,
  };
}

export const RENDERER_LING_ENDPOINT_URLS = buildRuntimeLingEndpointUrls(
  createRendererLingEndpointEnv(),
);
