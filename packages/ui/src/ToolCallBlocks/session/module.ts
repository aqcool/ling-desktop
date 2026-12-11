/**
 * session-tool-presentation 模块清单（architecture-governance managed 模块）。
 * 层：ui。修改 requires 时同步更新 architecture-policy.yaml（检查器会校验两者一致）。
 */
export const sessionToolPresentationModule = {
  id: "session-tool-presentation",
  requires: ["ui", "shared"],
  provides: ["session-tool-presentation"],
  publicEntrypoints: ["../../v4/WorkflowNotificationHoleRow.tsx", "contract.ts"],
} as const;
