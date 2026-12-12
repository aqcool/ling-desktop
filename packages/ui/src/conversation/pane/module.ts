/**
 * conversation-pane 模块清单（architecture-governance managed 模块）。
 * 层：ui。修改 requires 时同步更新 architecture-policy.yaml（检查器会校验两者一致）。
 */
export const conversationPaneModule = {
  id: "conversation-pane",
  requires: [
    "composer-edit-mode",
    "extension-slots",
    "gen-ui-protocol",
    "kokonut-ui",
    "managed-worktree-ui",
    "plugin-ui",
    "project-sidebar",
    "provider",
    "selection-comment",
    "shared",
    "side-pane-full-view",
    "ui",
  ],
  provides: ["conversation-pane"],
  publicEntrypoints: ["index.ts", "contract.ts"],
} as const;
