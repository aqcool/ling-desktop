import type { LingProvider } from "@ling/shared";

export const LING_MODE_OPTION_LABEL_IDS: Record<LingProvider, Record<string, string>> = {
  pi: {
    default: "mode.label.pi.default",
    build: "mode.label.pi.build",
    edit: "mode.label.pi.edit",
    plan: "mode.label.pi.plan",
    yolo: "mode.label.pi.yolo",
    guarded: "mode.label.pi.guarded",
  },
};

export const LING_MODE_OPTION_DESCRIPTION_IDS: Record<LingProvider, Record<string, string>> = {
  pi: {
    default: "mode.description.pi.default",
    build: "mode.description.pi.build",
    edit: "mode.description.pi.edit",
    plan: "mode.description.pi.plan",
    yolo: "mode.description.pi.yolo",
    guarded: "mode.description.pi.guarded",
  },
};

/** 审批框与输入框共用权限颜色，浅色/深色主题由语义 token 决定。 */
export function modeTriggerColor(mode: string) {
  if (mode === "guarded") return "text-icon-blue hover:text-icon-blue aria-expanded:text-icon-blue";
  if (mode === "yolo") return "text-warning hover:text-warning";
  return undefined;
}
