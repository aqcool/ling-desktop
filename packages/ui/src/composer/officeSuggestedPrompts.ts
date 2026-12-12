import finderIcon from "@/onboarding/assets/finder.png";
import terminalIcon from "@/onboarding/assets/terminal.png";
import type { DraftSuggestedPromptItem } from "@/composer/draftSuggestedPromptItems.js";

type RecommendedPromptCategory = "development" | "office" | "finance" | "utility";

type RecommendedPromptItem = DraftSuggestedPromptItem & {
  category: RecommendedPromptCategory;
};

export const officialSuggestedPrompts: RecommendedPromptItem[] = [
  {
    id: "official-6",
    category: "development",
    iconUrl: terminalIcon,
    label: {
      cn: "帮我检查当前仓库的结构、依赖和潜在风险",
      en: "Inspect this repository structure, dependencies, and potential risks",
    },
    prompt: {
      cn: "帮我快速梳理当前工作区的目录结构、关键入口和主要依赖，指出最值得优先关注的潜在风险或技术债，先不要修改代码。",
      en: "Inspect the current workspace structure, key entrypoints, and main dependencies, and highlight the highest-priority risks or technical debt without modifying files.",
    },
  },
  {
    id: "official-7",
    category: "office",
    iconUrl: finderIcon,
    label: {
      cn: "帮我看看当前电脑磁盘空间主要被什么占满了",
      en: "Show what is using up space on my computer",
    },
    prompt: {
      cn: "帮我分析这台电脑的磁盘占用情况，找出占空间最多的目录和大文件，区分系统文件、应用数据与个人文件；先不要删除任何文件。",
      en: "Analyze disk usage on this computer, identify the largest directories and files, and suggest safe cleanups without deleting any files.",
    },
  },
];

export function getRecommendedPromptPool(
  isOfficeMode: boolean,
  occupation?: string | null,
): DraftSuggestedPromptItem[] {
  const preferred = occupation === "finance" ? "finance" : isOfficeMode ? "office" : "development";
  return [
    ...officialSuggestedPrompts.filter((item) => item.category === preferred),
    ...officialSuggestedPrompts.filter((item) => item.category !== preferred),
  ];
}

export const defaultSuggestedPrompts: DraftSuggestedPromptItem[] = [
  {
    id: "office-organize",
    iconUrl: finderIcon,
    label: {
      cn: "帮我看看我现在电脑上什么文件占用了主要空间？",
      en: "Help me see which files are taking up the most space on my computer.",
    },
    prompt: {
      cn: "帮我看看我现在电脑上什么文件占用了主要空间？",
      en: "Help me see which files are taking up the most space on my computer.",
    },
  },
  {
    id: "office-clean",
    iconUrl: terminalIcon,
    label: {
      cn: "帮我梳理当前项目的架构和核心模块",
      en: "Summarize the architecture and core modules of this project.",
    },
    prompt: {
      cn: "帮我梳理当前项目的架构、核心模块与主要数据流。",
      en: "Summarize the architecture, core modules, and main data flows of this project.",
    },
  },
];
