export const MCP_TOOL_NAME_PREFIX = "mcp__";

/** 模型可见的 MCP 工具名都以 `mcp__` 开头。 */
export function isMcpToolName(name: string): boolean {
  return name.startsWith(MCP_TOOL_NAME_PREFIX);
}
