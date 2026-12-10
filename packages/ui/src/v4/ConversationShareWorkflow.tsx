import type { ToolCallRow } from "@zcode/shared/zcode-protocol-v4";
import type { Theme } from "@/useTheme.js";

export function hasConversationShareWorkflowDisplay(_row: ToolCallRow): boolean {
  return false;
}

export function ConversationShareWorkflow(_props: { row: ToolCallRow; theme: Theme }) {
  return null;
}
