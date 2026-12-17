import {
  getAssistantSummaryChangeFiles,
  getAssistantSummaryToolCategory,
  type ConversationAssistantWorkRenderItem,
} from "@/conversation/conversationAssistantWorkItems.js";
import { toolCallRowToLegacyNode } from "@/conversation/toolCallRowAdapter.js";
import type { ConversationRow, ToolCallRow } from "@ling/shared/ling-protocol-v4";
import { getPathLeaf } from "@/lib/path.js";

export type MessageLocation = { turnId: string; rowId: number };
export type Resource = { label: string } & (
  | { type: "file"; path: string }
  | { type: "message"; location: MessageLocation; key: string }
  | { type: "page"; url: string }
);

function collectPages(row: ToolCallRow, pages: Map<string, Resource>) {
  const tool = row.toolName.toLowerCase();
  function add(raw: unknown) {
    if (typeof raw !== "string") return;
    const url = URL.parse(raw);
    if (!url || !["http:", "https:"].includes(url.protocol) || url.username || url.password) return;
    pages.set(url.href, {
      type: "page",
      url: url.href,
      label: url.host + (url.pathname === "/" ? "" : url.pathname),
    });
  }
  if (
    [
      "fetch_content",
      "web_fetch",
      "webfetch",
      "get_search_content",
      "browser",
      "browser_navigate",
    ].includes(tool)
  ) {
    const input = row.input ?? toolCallRowToLegacyNode(row).toolCall.input;
    if (input && typeof input === "object") {
      if ("url" in input) add(input.url);
      if ("urls" in input && Array.isArray(input.urls)) input.urls.forEach(add);
    }
  }
  // 只解析检索工具的结果，不把对话、命令输出中的任意网址列为浏览记录。
  if (tool === "web_search" || tool === "websearch" || tool === "source_check") {
    for (const match of row.output?.text.matchAll(/https?:\/\/[^\s<>"'\x60\]]+/gi) ?? []) {
      add(match[0].replace(/[),.，。]+$/u, ""));
    }
  }
}

export function sessionResources(rows: readonly ConversationRow[], cwd: string) {
  const outputs = new Map<string, Resource>();
  const pages = new Map<string, Resource>();
  const sources = new Map<string, Resource>();
  // 壳层的 activeTaskChangeSummary 已不再写入。沿用会话摘要的写入判定和路径去重，跳过撤销轮次。
  const writes: ConversationAssistantWorkRenderItem[] = [];
  const reverted = new Set<string>();
  let completedGitTools = 0;
  for (const row of rows) {
    if (row.kind === "turnHeader" && row.fileChanges?.state === "reverted")
      reverted.add(row.turnId);
    if (
      row.kind === "toolCall" &&
      (row.status === "success" || row.status === "error" || row.status === "cancelled")
    ) {
      if (row.status === "success") collectPages(row, pages);
      if (reverted.has(row.turnId)) continue;
      const category = getAssistantSummaryToolCategory(row);
      // 同一文件可能连续写入，命令失败前也可能已经改动文件。按结束的操作触发刷新，不按产出文件数。
      if (category === "change" || category === "run") completedGitTools++;
      if (category === "change" && row.status === "success")
        writes.push({ kind: "row", key: row.toolCallId, row });
    }
    if (row.kind === "artifact") {
      outputs.set(row.logicalArtifactKey, {
        type: "message",
        key: row.logicalArtifactKey,
        label: row.displayName,
        location: { turnId: row.turnId, rowId: row.rowId },
      });
    }
    if (row.kind === "userInput" && row.origin === "realUser") {
      for (const [index, file] of (row.attachments ?? []).entries()) {
        sources.set(file.ref, {
          type: "message",
          key: row.rowId + ":" + index,
          label: file.fileName,
          location: { turnId: row.turnId, rowId: row.rowId },
        });
      }
    }
  }
  for (const { path } of getAssistantSummaryChangeFiles(writes, cwd)?.files ?? []) {
    outputs.set(path, { type: "file", path, label: getPathLeaf(path) });
  }
  return {
    completedGitTools,
    outputs: [...outputs.values()],
    pages: [...pages.values()],
    sources: [...sources.values()],
  };
}
