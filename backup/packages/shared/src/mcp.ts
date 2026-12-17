export const LING_CUA_OFFICIAL_PLUGIN_ID = "computer-use@ling-plugins-official";

/** Pi 的配置保持开放，以便同步和导入时原样保留未知字段。 */
export interface McpServerConfig extends Record<string, unknown> {
  type?: string;
  url?: string;
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  headers?: Record<string, string>;
  enabled?: boolean;
}
