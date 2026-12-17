export const LING_OFFICIAL_PLUGIN_MARKETPLACE = "ling-plugins-official";
export type PluginComponentKind = "agent" | "command" | "skill" | "hook" | "mcp";

export interface PluginComponentItem {
  name: string;
  /** 发现的 agent 源文件路径；仅供 CLI 加载，不投影到组件详情协议。 */
  path?: string;
  /** 来自组件 frontmatter / manifest 的描述；缺失时省略，绝不伪造。 */
  description?: string;
}

export interface PluginComponentGroup {
  kind: PluginComponentKind;
  items: PluginComponentItem[];
}

export type PluginUiSurfaceAvailability = "session";
/** 标题：单一字符串或按 locale 键的映射（`{ "zh-CN": "...", "en-US": "..." }`）。 */
export type PluginUiSurfaceTitle = string | Record<string, string>;
export interface PluginUiSurfaceDefinition {
  id: string;
  title: PluginUiSurfaceTitle;
  icon?: string;
  /** 运行时 namespaced MCP server 名（`plugin:${name}:${server}`），UI 直接用它调 mcp/uiReadResource。 */
  server: string;
  /** 清单里声明的原始 server 键，仅供诊断与展示。 */
  declaredServer: string;
  /** 必须以 `ui://` 开头。 */
  resourceUri: string;
  availability: PluginUiSurfaceAvailability;
  placement?: "composer";
}

export interface PluginMetadata {
  components: PluginComponentGroup[];
  enabled: boolean;
  id: string;
  marketplace: string;
  mcpServerNames: string[];
  name: string;
  rootPath: string;
  /** 清单 `ui.surfaces[]` 解析结果（已校验）；未声明或全部非法时缺省。 */
  uiSurfaces?: PluginUiSurfaceDefinition[];
}

// ============================================================
// Plugin 对话引用（@ Plugin capability hint）的身份 catalog 契约。
// 语义：catalog 在 Session（App）创建时冻结，
// 只承载身份与能力"声明"；实际注入能力每轮与 live inventory 取交集。
// ============================================================

export interface PluginReferenceCatalogEntry {
  /** 稳定 Plugin ID：`${manifest.name}@${marketplace}`，canonical plugin:// 链接的唯一身份。 */
  pluginId: string;
  /** manifest name（Skill/MCP/Subagent runtime 名字空间的基），仅用于展示与 provenance 匹配，不具权威性。 */
  name: string;
  marketplace: string;
  /** catalog 冻结时刻的启用态；disabled 条目保留用于 `disabled_in_session` 诊断，不可被引用。 */
  enabled: boolean;
  /**
   * 与本条目共享 manifest.name 的其他 enabled Plugin stable IDs。
   * 非空即 V1 fail closed 冲突：Picker 禁选、runtime 按 ambiguous 跳过，
   * 禁止 last-write-wins 或 display name 猜测。
   */
  conflictingPluginIds: string[];
  /** 身份声明的 Skill qualified names（`${name}:${skill}`）；来自组件枚举，与 live 发现解耦。 */
  skillQualifiedNames: string[];
  /** 身份声明的 namespaced MCP server names（`plugin:${name}:${server}`）。 */
  mcpServerNames: string[];
  /** 身份声明的 canonical Subagent names（`${name}:${agent}`）；来自组件枚举。 */
  subagentNames: string[];
  /**
   * Plugin 根目录，仅供 runtime 对 live Skill/Subagent 做 provenance 回溯（rootPath 前缀判定）。
   * 禁止进入 provider reminder 或协议投影——路径不属于 identifiers-only 契约。
   */
  rootPath: string;
  /** 面板入口声明（A5）；供 host 在 session 冻结 catalog 里查面板定义。 */
  uiSurfaces?: PluginUiSurfaceDefinition[];
}

export interface PluginReferenceCatalog {
  plugins: PluginReferenceCatalogEntry[];
}
