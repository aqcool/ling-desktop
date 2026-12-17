import { createServerHostServices } from "@ling/services/node";

import { createHttpServer, resolveHttpServerId } from "./http.js";

async function main(): Promise<void> {
  const port = Number(process.env["PORT"]) || 3030;
  const host = process.env["LING_SERVER_HOST"]?.trim() || process.env["HOST"]?.trim() || undefined;
  const staticRoot = process.env["LING_WEB_STATIC_ROOT"]?.trim() || undefined;
  const authToken = process.env["LING_SERVER_AUTH_TOKEN"]?.trim() || undefined;
  const serverId = resolveHttpServerId();
  const { services, workspaceIdentityMapper, migrationFailedPathCount } =
    await createServerHostServices({
      sourceServerId: serverId,
    });

  createHttpServer(services, port, {
    serverId,
    workspaceIdentityMapper,
    migrationFailedPathCount,
    virtualProjects: true,
    ...(host ? { host } : {}),
    ...(staticRoot ? { staticRoot, spaFallback: true } : {}),
    ...(authToken ? { authToken, authRequired: true } : {}),
  });
}

void main().catch((error: unknown) => {
  console.error("[ling-server:http] startup failed", error);
  process.exitCode = 1;
});
