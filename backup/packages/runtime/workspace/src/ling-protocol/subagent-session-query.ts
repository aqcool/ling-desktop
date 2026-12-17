import { Buffer } from "node:buffer";
import { z } from "zod";
import {
  SessionEventType,
  selectActiveConversationBranch,
  type MessageWithParts,
  type SessionEvent,
  type SessionInfo,
} from "@ling/contracts";
import type { LingSessionEndedSubagent, LingSessionRunningSubagent } from "@ling/shared";

type Item = LingSessionEndedSubagent | LingSessionRunningSubagent;
interface Candidate {
  item: Item;
  parentMessageIds: string[];
}

const receipts = z
  .array(
    z.object({
      taskId: z.string().min(1),
      childSessionId: z.string().min(1),
      agent: z.string().min(1),
      task: z.string().min(1),
      startedAt: z.number().int().nonnegative(),
      endedAt: z.number().int().nonnegative(),
      status: z.enum(["completed", "failed", "stopped"]),
      result: z.string(),
    }),
  )
  .max(8);
const lifecycle = z.object({
  agentId: z.string(),
  agentType: z.string(),
  childSessionId: z.string(),
  parentToolCallId: z.string(),
  parentMessageId: z.string(),
  description: z.string(),
  status: z.enum(["running", "completed", "failed", "stopped"]),
});
function ended(status: "completed" | "failed" | "stopped"): LingSessionEndedSubagent["status"] {
  return status === "completed" ? "success" : status === "stopped" ? "cancelled" : "failed";
}

function collectCandidates(
  session: SessionInfo,
  messages: readonly MessageWithParts[],
  events?: readonly SessionEvent[],
) {
  const active = selectActiveConversationBranch(messages, {
    branchCutAfterMessageId: session.revert?.branchCutAfterMessageID,
    rewindCreatedMessageId: session.revert?.createdMessageID,
    rewindKeptMessageIds: session.revert?.keptMessageIDs,
    rewindTargetMessageId: session.revert?.targetMessageID,
  });
  const ids = new Set<string>(active.map((message) => message.info.id));
  // 同一个 Pi 工具调用可以派发多个子任务。必须按 childSessionId 合并，按 callID 会吞掉同批的其它任务。
  const rows = new Map<string, Candidate>();
  for (const message of active) {
    for (const part of message.parts) {
      if (part.type !== "tool" || part.tool !== "subagent" || part.state.status !== "completed")
        continue;
      let raw: unknown;
      try {
        raw = JSON.parse(part.state.output);
      } catch {
        continue;
      }
      const parsed = receipts.safeParse(raw);
      if (!parsed.success) continue;
      for (const r of parsed.data)
        rows.set(r.childSessionId, {
          parentMessageIds: [message.info.id],
          item: {
            childSessionId: r.childSessionId,
            agentId: r.taskId,
            toolCallId: part.callID,
            subagentType: r.agent,
            title: r.task,
            status: ended(r.status),
            startedAt: r.startedAt,
            endedAt: r.endedAt,
            summary: r.result.slice(0, 240),
          },
        });
    }
  }
  // 派发时父工具还没有结算。只补入活动分支的实时事件，重启后以已结算记录为准。
  for (const event of events ?? []) {
    if (
      event.type !== SessionEventType.SubagentSpawned &&
      event.type !== SessionEventType.SubagentStopped
    )
      continue;
    const parsed = lifecycle.safeParse(event.payload);
    if (!parsed.success) continue;
    const p = parsed.data;
    if (!ids.has(p.parentMessageId)) continue;
    const previous = rows.get(p.childSessionId)?.item;
    if (previous && previous.status !== "running") continue;
    const time = event.timestamp.getTime();
    const base = {
      childSessionId: p.childSessionId,
      agentId: p.agentId,
      toolCallId: p.parentToolCallId,
      subagentType: p.agentType,
      title: p.description,
      startedAt: previous?.startedAt ?? time,
    };
    rows.set(p.childSessionId, {
      parentMessageIds: [p.parentMessageId],
      item:
        p.status === "running"
          ? { ...base, status: "running" }
          : { ...base, status: ended(p.status), endedAt: time },
    });
  }
  return rows;
}
export function collectSubagentParentMessageIds(
  session: SessionInfo,
  messages: readonly MessageWithParts[],
  events?: readonly SessionEvent[],
) {
  return Object.fromEntries(
    Array.from(collectCandidates(session, messages, events), ([id, row]) => [
      id,
      row.parentMessageIds,
    ]),
  );
}
export function collectSubagentChildSessionIds(
  session: SessionInfo,
  messages: readonly MessageWithParts[],
  events?: readonly SessionEvent[],
) {
  return [...collectCandidates(session, messages, events).keys()];
}
export function projectSessionSubagents(input: {
  revision: number;
  parentSession: SessionInfo;
  messages: readonly MessageWithParts[];
  parentEvents?: readonly SessionEvent[];
  childSessionsById: ReadonlyMap<string, SessionInfo>;
}) {
  const running: LingSessionRunningSubagent[] = [];
  const ended: LingSessionEndedSubagent[] = [];
  for (const { item } of collectCandidates(
    input.parentSession,
    input.messages,
    input.parentEvents,
  ).values()) {
    const child = input.childSessionsById.get(item.childSessionId);
    if (child?.taskType !== "subagent_child" || child.parentID !== input.parentSession.id) continue;
    if (item.status === "running" || item.status === "blocked" || item.status === "waiting")
      running.push(item);
    else ended.push(item as LingSessionEndedSubagent);
  }
  running.sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0));
  ended.sort(
    (a, b) =>
      (b.endedAt ?? 0) - (a.endedAt ?? 0) || b.childSessionId.localeCompare(a.childSessionId),
  );
  return { revision: input.revision, running, ended };
}
function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}

function encodeCursor(item: LingSessionEndedSubagent): string {
  return Buffer.from(
    JSON.stringify({ childSessionId: item.childSessionId, endedAt: item.endedAt ?? 0 }),
  ).toString("base64url");
}

function decodeCursor(cursor: string | undefined): {
  childSessionId: string;
  endedAt: number;
} | null {
  if (!cursor) return null;
  try {
    const value = asRecord(
      JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) as unknown,
    );
    const childSessionId = nonEmptyString(value.childSessionId);
    const endedAt = value.endedAt;
    return childSessionId && typeof endedAt === "number" ? { childSessionId, endedAt } : null;
  } catch {
    return null;
  }
}

export function paginateEndedSubagents(
  ended: readonly LingSessionEndedSubagent[],
  options: { cursor?: string; limit: number },
): { items: LingSessionEndedSubagent[]; nextCursor?: string } {
  const cursor = decodeCursor(options.cursor);
  const start = cursor
    ? ended.findIndex(
        (item) =>
          (item.endedAt ?? 0) < cursor.endedAt ||
          ((item.endedAt ?? 0) === cursor.endedAt &&
            item.childSessionId.localeCompare(cursor.childSessionId) < 0),
      )
    : 0;
  if (start < 0) return { items: [] };
  const items = ended.slice(start, start + options.limit);
  const last = items.at(-1);
  return {
    items,
    ...(last && start + items.length < ended.length ? { nextCursor: encodeCursor(last) } : {}),
  };
}
