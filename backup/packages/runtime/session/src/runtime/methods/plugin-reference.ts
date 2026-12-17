// plugin_reference reminder 的 turn-start 注入。
// 契约：解析 canonical text → 冻结 catalog →
// 与 live Skill/MCP/Subagent inventory 取交集 → 生成本轮 model-only reminder。
// 失败语义：对话 fail open（任何异常都不阻塞本轮），能力注入 fail closed（异常时不注入）。
import {
  buildPluginReferenceReminderBody,
  extractPluginReferences,
  type LivePluginSubagent,
} from "../../plugin-reference/index.js";
import { systemReminderAttachmentEntry } from "../../agent/message-history.js";
import { commitTurnRequestEntries } from "./turn-output-token-continuation.js";
import type { TurnRequestState } from "./turn-loop-state.js";
import { createMessageId, traceContextToLogContext } from "../deps.js";
import type { TraceContext } from "../deps.js";
import type { SessionContext } from "../internal.js";

function collectLivePluginSubagents(runtime: SessionContext): LivePluginSubagent[] {
  const subagents: LivePluginSubagent[] = [];
  for (const profile of runtime.getAgentDefinitions().activeAgents) {
    const name = profile.name.trim();
    const path = profile.path?.trim();
    // Plugin profile 由 bootstrap 从 Markdown 成功解析后才进入 config，且一定携带 path。
    // 无 path 的内置/inline profile 无法做 provenance 回溯，按 fail closed 跳过。
    if (!name || !path) continue;
    subagents.push({ name, path });
  }
  return subagents;
}

export async function injectPluginReferenceReminderFromTurn(
  this: SessionContext,
  userInput: string,
  traceContext: TraceContext,
  requestState: TurnRequestState,
): Promise<void> {
  // 无引用是绝对主路径：不 touch MCP/skills，零开销返回。
  const extraction = extractPluginReferences(userInput);
  if (extraction.references.length === 0) {
    if (extraction.invalidCount > 0) {
      this.logger?.debug("Plugin reference parse rejected invalid destinations", {
        ...traceContextToLogContext(traceContext),
        event: "plugin_reference.parse.invalid",
        invalidCount: extraction.invalidCount,
        module: "core.runtime",
      });
    }
    return;
  }

  const startedAt = Date.now();
  try {
    const liveSubagents = collectLivePluginSubagents(this);
    const result = buildPluginReferenceReminderBody({
      references: extraction.references,
      catalog: this.config.pluginReferenceCatalog,
      liveSkills: [],
      liveMcpServers: [],
      liveSubagents,
    });
    // 每轮与消息流同数量级 → 必须 debug（生产 no-op），只输出受控标识与计数。
    this.logger?.debug("Plugin reference reminder resolved", {
      ...traceContextToLogContext(traceContext),
      durationMs: Date.now() - startedAt,
      event: "plugin_reference.reminder.resolved",
      invalidCount: extraction.invalidCount,
      mcpServerCount: result.diagnostics.mcpServerCount,
      module: "core.runtime",
      referenceCount: extraction.references.length,
      resolvedPluginIds: result.diagnostics.resolvedPluginIds,
      skillCount: result.diagnostics.skillCount,
      subagentCount: result.diagnostics.subagentCount,
      skipped: result.diagnostics.skipped,
      truncated: result.diagnostics.truncated || extraction.truncatedCount > 0,
    });
    if (!result.body) return;
    commitTurnRequestEntries(this, requestState, [
      systemReminderAttachmentEntry("plugin_reference", result.body),
    ]);
    // 根因：只写 runtime attachment 会让热会话保留 reminder、cold resume 却丢失，
    // 历史消息序列因此错位并破坏 provider 前缀缓存。先注入再以 model-only notice
    // 原文落库，通用 hydration 会按同一 source 重建 attachment，UI 不产生用户气泡。
    await this.persistSyntheticUserNoticeForSession({
      messageID: createMessageId(),
      sessionId: this.sessionId,
      source: "plugin_reference",
      text: result.body,
      traceContext,
    });
  } catch (error) {
    // 对话 fail open：reminder 生成失败不影响本轮发送；能力注入 fail closed：不写任何兜底内容。
    this.logger?.debug("Plugin reference reminder generation failed", {
      ...traceContextToLogContext(traceContext),
      durationMs: Date.now() - startedAt,
      error: error instanceof Error ? error.message : String(error),
      event: "plugin_reference.reminder.failed",
      module: "core.runtime",
      referenceCount: extraction.references.length,
    });
  }
}
