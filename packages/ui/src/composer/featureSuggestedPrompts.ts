import finderIcon from "@/onboarding/assets/finder.png";
import terminalIcon from "@/onboarding/assets/terminal.png";
import type { DraftSuggestedPromptItem } from "@/composer/draftSuggestedPromptItems.js";

type FeatureRecommendedPrompt = DraftSuggestedPromptItem & {
  mode: "office" | "coding";
};

export const featureSuggestedPrompts: FeatureRecommendedPrompt[] = [
  {
    id: "feature-disk-usage",
    mode: "office",
    iconUrl: terminalIcon,
    label: {
      cn: "帮我看看电脑空间主要被什么占满了",
      en: "Show what is using up space on my computer",
    },
    prompt: {
      cn: "帮我分析这台电脑的磁盘占用情况，找出占空间最多的目录和大文件，区分系统文件、应用数据与个人文件。告诉我哪些可以考虑清理、预计能释放多少空间；先不要删除任何文件。",
      en: "Analyze disk usage on this computer. Identify the largest directories and files, distinguish system files, application data, and personal files, and estimate what I could safely clean up. Do not delete any files.",
    },
  },
  {
    id: "feature-office-organize",
    mode: "office",
    iconUrl: finderIcon,
    label: {
      cn: "帮我整理当前文件夹并生成清晰目录说明",
      en: "Organize this folder and generate a clear overview",
    },
    prompt: {
      cn: "帮我查看当前工作区里的文件分布，按主题分类给出整理建议，先列出方案确认后再执行移动或重命名。",
      en: "Inspect the files in this workspace, propose a clear organization plan by topic, and wait for my confirmation before moving or renaming anything.",
    },
  },
  {
    id: "feature-coding-arch",
    mode: "coding",
    iconUrl: terminalIcon,
    label: {
      cn: "帮我梳理当前仓库的架构和关键调用链",
      en: "Map this repository’s architecture and key call paths",
    },
    prompt: {
      cn: "帮我阅读当前仓库的核心入口与模块划分，总结整体架构、状态所有者和关键调用链，先不要修改代码。",
      en: "Inspect this repository’s core entrypoints and modules, and summarize the architecture, state ownership, and key call paths without modifying code.",
    },
  },
  {
    id: "feature-coding-review",
    mode: "coding",
    iconUrl: finderIcon,
    label: {
      cn: "帮我审查最近的 Git 改动并指出潜在 Bug",
      en: "Review recent Git changes and spot potential bugs",
    },
    prompt: {
      cn: "帮我检查当前仓库最近的 Git 提交和未提交改动，按严重程度指出潜在 Bug、边界条件遗漏或性能隐患，并给出最小修复建议。",
      en: "Review recent commits and working-tree changes in this repository, highlight potential bugs, edge cases, or performance issues by severity, and suggest minimal fixes.",
    },
  },
];

export function getRecommendedPromptPool(isOfficeMode: boolean): DraftSuggestedPromptItem[] {
  const mode = isOfficeMode ? "office" : "coding";
  return featureSuggestedPrompts.filter((item) => item.mode === mode);
}
