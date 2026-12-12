import { buildRuntimeLingApiUrl, resolveZaiBusinessBaseUrl } from "@ling/shared";

export const LING_CLIENT_SCENES_URL = buildRuntimeLingApiUrl(
  process.env,
  "/api/v1/client/scenes",
);

export const ZAI_API_HOST = resolveZaiBusinessBaseUrl(process.env);
