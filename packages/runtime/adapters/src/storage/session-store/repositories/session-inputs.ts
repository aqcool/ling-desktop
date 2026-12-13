// 输入在 admitted 阶段由队列持有。提升后正文归会话，账本只保留幂等关联和顺序。
import type { DatabaseSync } from "node:sqlite";
import type {
  MessageInfo,
  MessageWithParts,
  MessagePart,
  SessionId,
  SessionInputDelivery,
  SessionInputRecord,
  SessionInputStatus,
  TurnInputIntentMetadata,
} from "@ling/contracts";
import { encodeJson } from "../json.js";
import * as sessionEntryRepository from "./session-entries.js";

interface SessionInputRow {
  id: string;
  session_id: string;
  kind: string;
  delivery: string;
  payload: string;
  admitted_sequence: number;
  promoted_sequence: number | null;
  promoted_message_id: string | null;
  status: string;
  status_reason: string | null;
  time_created: number;
  time_updated: number;
}

export function saveSessionInput(
  db: DatabaseSync,
  input: {
    id: string;
    sessionID: SessionId;
    kind: string;
    delivery: SessionInputDelivery;
    payload: { text: string; [key: string]: unknown };
  },
): void {
  const now = Date.now();
  // admitted_sequence 按 session 内账本单调分配；同 id 重入会用 runtime 的实际
  // kind/delivery/payload 修正预准入。排队事件不带命令类型，不能覆盖首次准入的命令关联。
  db.prepare(
    `
      insert into session_input (
        id, session_id, kind, delivery, payload,
        admitted_sequence, status, time_created, time_updated
      )
      values (
        ?, ?, ?, ?, ?,
        (
          select coalesce(max(admitted_sequence), -1) + 1
          from session_input
          where session_id = ?
        ),
        'admitted', ?, ?
      )
      on conflict(id) do update set
        kind = excluded.kind,
        delivery = excluded.delivery,
        payload = case when json_extract(session_input.payload, '$.sourceCommandType') is null
          then excluded.payload
          else json_set(excluded.payload,
            '$.sourceCommandType', json_extract(session_input.payload, '$.sourceCommandType'),
            '$.conversationInputIntent.sourceCommandId', json_extract(session_input.payload, '$.conversationInputIntent.sourceCommandId'))
        end,
        time_updated = excluded.time_updated
      where session_input.status = 'admitted' and session_input.session_id = excluded.session_id
      `,
  ).run(
    input.id,
    input.sessionID,
    input.kind,
    input.delivery,
    encodeJson(input.payload) ?? "{}",
    input.sessionID,
    now,
    now,
  );
}

function decodePayload(raw: string): { text: string; [key: string]: unknown } {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? ({ text: "", ...(parsed as Record<string, unknown>) } as {
          text: string;
          [key: string]: unknown;
        })
      : { text: "" };
  } catch {
    return { text: "" };
  }
}

interface SessionInputPatch {
  delivery?: SessionInputDelivery;
  id: string;
  intent?: TurnInputIntentMetadata;
  text?: string;
  queuePosition?: number;
}

function patchObject(value: unknown, patch: SessionInputPatch): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const current = value as Record<string, unknown>;
  const order = current.order;
  const intent = patch.intent;
  return {
    ...current,
    ...(patch.text !== undefined ? { text: patch.text } : {}),
    ...(patch.queuePosition !== undefined || intent?.queuePosition !== undefined
      ? {
          order:
            order && typeof order === "object" && !Array.isArray(order)
              ? {
                  ...(order as Record<string, unknown>),
                  queuePosition: patch.queuePosition ?? intent?.queuePosition,
                }
              : { queuePosition: patch.queuePosition ?? intent?.queuePosition },
        }
      : {}),
    ...(intent
      ? {
          delivery: {
            requested: intent.requestedDelivery,
            admitted: intent.admittedDelivery,
            ...(intent.fallbackReasonCode ? { fallbackReasonCode: intent.fallbackReasonCode } : {}),
          },
          steer: intent.fallbackReasonCode
            ? { state: "fellBack", reasonCode: intent.fallbackReasonCode }
            : current.steer,
        }
      : {}),
  };
}

/** queue edit/reorder 必须同步更新 durable intent，避免 CLI restart 后恢复旧 payload。 */
export async function updateSessionInputs(
  db: DatabaseSync,
  input: {
    sessionID: SessionId;
    updates: SessionInputPatch[];
  },
): Promise<void> {
  if (input.updates.length === 0) return;
  const read = db.prepare(
    "select delivery, payload from session_input where id = ? and session_id = ? and status = 'admitted'",
  );
  const write = db.prepare(
    "update session_input set delivery = ?, payload = ?, time_updated = ? where id = ? and session_id = ? and status = 'admitted'",
  );
  db.exec("begin immediate");
  try {
    const now = Date.now();
    for (const update of input.updates) {
      const row = read.get(update.id, input.sessionID) as
        | { delivery: SessionInputDelivery; payload: string }
        | undefined;
      if (!row) continue;
      const payload = decodePayload(row.payload);
      if (update.text !== undefined) payload.text = update.text;
      if ("conversationInputIntent" in payload) {
        payload.conversationInputIntent = patchObject(payload.conversationInputIntent, update);
      }
      // 兼容当前 runtime metadata；新写入权威格式仍是 conversationInputIntent。
      if (update.intent) {
        payload.intent = update.intent;
      } else if ("intent" in payload && update.queuePosition !== undefined) {
        const intent = payload.intent;
        if (intent && typeof intent === "object" && !Array.isArray(intent)) {
          payload.intent = {
            ...(intent as Record<string, unknown>),
            queuePosition: update.queuePosition,
          };
        }
      }
      write.run(
        update.delivery ?? row.delivery,
        encodeJson(payload) ?? "{}",
        now,
        update.id,
        input.sessionID,
      );
    }
    db.exec("commit");
  } catch (error) {
    db.exec("rollback");
    throw error;
  }
}

interface Promotion {
  id: string;
  sessionID: SessionId;
  message: MessageInfo;
  parts: MessagePart[];
}

function contextIds(message: MessageInfo): string[] {
  const intent = message.metadata?.inputIntent as { sharedContextRefs?: unknown } | undefined;
  const refs = intent?.sharedContextRefs;
  if (!Array.isArray(refs)) return [];
  return refs.flatMap((ref) =>
    ref?.kind === "shared_context_import" && typeof ref.context_id === "string"
      ? [ref.context_id as string]
      : [],
  );
}

// 文件候选和数据库事务共用同一份变更计划。等待文件 IO 后，事务内再次检查准入状态。
export function stagePromotion(db: DatabaseSync, input: Promotion, rows: MessageWithParts[]) {
  const { sessionID, message, parts } = input;
  if (
    message.sessionID !== sessionID ||
    parts.some((p) => p.sessionID !== sessionID || p.messageID !== message.id)
  )
    throw new Error("Input promotion owner mismatch");
  const read = db.prepare(
    "select status,promoted_message_id,payload from session_input where id=? and session_id=?",
  );
  const admitted = read.get(input.id, sessionID);
  if (admitted?.status === "promoted" && admitted.promoted_message_id === message.id) return false;
  const contexts = contextIds(message).map((contextId) => {
    const entry = sessionEntryRepository
      .sessionEntries(db, { sessionID, type: "v4/shared_context_import" })
      .find(
        (candidate) => (candidate.data as { contextId?: string } | null)?.contextId === contextId,
      );
    if (!entry) throw new Error("shared context import is missing");
    const data = entry.data as Record<string, unknown>;
    if (!["pending", "reserved"].includes(String(data.status)))
      throw new Error("shared context import is no longer attachable");
    const context = rows.find((row) => row.info.metadata?.contextId === contextId);
    if (context)
      context.info = {
        ...context.info,
        metadata: { ...context.info.metadata, sharedContextStatus: "attached" },
      };
    return { entry, data };
  });
  if (admitted && admitted.status !== "admitted") throw new Error("Input is no longer admitted");
  if (rows.some((row) => row.info.id === message.id))
    throw new Error("Input message already exists");
  rows.push({ info: message, parts: [...parts] });
  return {
    commit() {
      const current = read.get(input.id, sessionID);
      if (current?.status !== admitted?.status || current?.payload !== admitted?.payload)
        throw new Error("Input changed during promotion");
      for (const { entry, data } of contexts) {
        const result = db
          .prepare(`update session_entry set data=?,time_updated=?
          where session_id=? and id=? and type='v4/shared_context_import' and data=?`)
          .run(
            JSON.stringify({ ...data, status: "attached", attachedMessageId: message.id }),
            Date.now(),
            sessionID,
            entry.id,
            JSON.stringify(data),
          );
        if (!result.changes) throw new Error("shared context import is no longer attachable");
      }
      if (admitted)
        markSessionInputPromoted(db, { id: input.id, sessionID, promotedMessageID: message.id });
    },
  };
}

// 提升后清空整个 payload 会让重启后的 createSession 失去查重依据。
// 两条终态写入路径共享白名单，正文与附件只在准入期间留在队列。
const terminalPayload = `json_patch(
  case when json_extract(payload, '$.conversationInputIntent.sourceCommandId') is null then '{}'
    else json_object('conversationInputIntent', json_object('sourceCommandId', json_extract(payload, '$.conversationInputIntent.sourceCommandId')))
  end,
  json_object('sourceCommandType', json_extract(payload, '$.sourceCommandType'))
)`;

export function markSessionInputPromoted(
  db: DatabaseSync,
  input: { id: string; sessionID: SessionId; promotedMessageID: string },
): void {
  db.prepare(
    `
      update session_input
      set status = 'promoted', payload = ${terminalPayload},
          promoted_message_id = ?,
          promoted_sequence = (
            select coalesce(max(promoted_sequence), -1) + 1
            from session_input
            where session_id = ?
          ),
          time_updated = ?
      where id = ? and session_id = ? and status = 'admitted'
      `,
  ).run(input.promotedMessageID, input.sessionID, Date.now(), input.id, input.sessionID);
}

export async function settleSessionInput(
  db: DatabaseSync,
  input: {
    id: string;
    sessionID: SessionId;
    status: "cancelled" | "discarded" | "failed";
    reason?: string;
  },
): Promise<void> {
  // 只收口未终态的记录：promoted 后到达的迟到 discard 不得回退状态。
  db.prepare(
    `
      update session_input
      set status = ?, status_reason = ?, payload = ${terminalPayload}, time_updated = ?
      where id = ? and session_id = ? and status = 'admitted'
      `,
  ).run(input.status, input.reason ?? null, Date.now(), input.id, input.sessionID);
}

export async function listSessionInputs(
  db: DatabaseSync,
  input: { sessionID: SessionId; status?: SessionInputStatus },
): Promise<SessionInputRecord[]> {
  const rows = (input.status
    ? db
        .prepare(
          `
            select * from session_input
            where session_id = ? and status = ?
            order by admitted_sequence
            `,
        )
        .all(input.sessionID, input.status)
    : db
        .prepare(
          `
            select * from session_input
            where session_id = ?
            order by admitted_sequence
            `,
        )
        .all(input.sessionID)) as unknown as SessionInputRow[];
  return rows.map(decodeSessionInputRow);
}

export async function getSessionInputById(
  db: DatabaseSync,
  id: string,
): Promise<SessionInputRecord | null> {
  const row = db.prepare("select * from session_input where id = ?").get(id) as
    | SessionInputRow
    | undefined;
  return row ? decodeSessionInputRow(row) : null;
}

function decodeSessionInputRow(row: SessionInputRow): SessionInputRecord {
  const payload = decodePayload(row.payload);
  return {
    id: row.id,
    sessionID: row.session_id as SessionId,
    kind: row.kind,
    delivery:
      row.delivery === "startNow" || row.delivery === "guide" || row.delivery === "queue"
        ? row.delivery
        : "queue",
    payload,
    admittedSequence: row.admitted_sequence,
    ...(row.promoted_sequence !== null ? { promotedSequence: row.promoted_sequence } : {}),
    ...(row.promoted_message_id !== null
      ? { promotedMessageID: row.promoted_message_id as SessionInputRecord["promotedMessageID"] }
      : {}),
    status: (["admitted", "promoted", "cancelled", "discarded", "failed"].includes(row.status)
      ? row.status
      : "admitted") as SessionInputStatus,
    ...(row.status_reason !== null ? { statusReason: row.status_reason } : {}),
    time: { created: row.time_created, updated: row.time_updated },
  };
}
