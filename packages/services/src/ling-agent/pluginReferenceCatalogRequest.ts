import {
  lingProtocolMethods,
  lingPluginsReferenceCatalogResultSchema,
  type LingPluginsReferenceCatalogParams,
} from "@ling/shared";
import type { LingProtocolClient } from "#src/ling-agent/lingProtocolClient.js";

/** 旧协议严格校验响应；新展示字段走独立入口，只有 -32601 能证明旧 Agent 不支持。 */
export async function requestPluginReferenceCatalog(
  client: Pick<LingProtocolClient, "request">,
  params: LingPluginsReferenceCatalogParams,
) {
  try {
    return await client.request(
      lingProtocolMethods.pluginsReferenceCatalogWithCategory,
      params,
      lingPluginsReferenceCatalogResultSchema,
    );
  } catch (error) {
    if (!(typeof error === "object" && error !== null && "code" in error && error.code === -32601))
      throw error;
    return client.request(
      lingProtocolMethods.pluginsReferenceCatalog,
      params,
      lingPluginsReferenceCatalogResultSchema,
    );
  }
}
