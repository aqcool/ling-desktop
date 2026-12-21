import { isWaitingSteer, type SessionOutcome, type ToolPart } from '@/lib/opencode/model';
import { isTodoWriteTool } from '@/lib/opencode/tools';
import { isSessionNoticePart } from '@/lib/opencode/session-notices';
import { messagesBefore } from '@/sync/message-ordering';
import { useSessionMessagesSelector, useSessionSelector, useSessionStatus } from '@/sync/sync-context';

type Turn = { start?: number; end?: number; outcome?: SessionOutcome; write?: ToolPart; parts: ToolPart[] };
export type WorkStatusTurn = Turn & { running: boolean };

const sameTurn = (a: Turn, b: Turn) => a.start === b.start && a.end === b.end && a.outcome === b.outcome &&
  a.parts.length === b.parts.length && a.parts.every((part, i) => part === b.parts[i]);

export function useWorkStatusTurn(sessionId: string | null, directory: string | null): WorkStatusTurn {
  const folder = directory ?? undefined;
  const { revert, idle, outcome } = useSessionSelector(sessionId, folder, (session) => ({
    revert: session?.revert?.messageID, idle: session?.time.idle, outcome: session?.outcome,
  }), (a, b) => a.revert === b.revert && a.idle === b.idle && a.outcome === b.outcome);
  const status = useSessionStatus(sessionId ?? '', folder);
  const running = status?.type === 'busy' || status?.type === 'retry';
  const turn = useSessionMessagesSelector<Turn>(sessionId ?? '', folder, (messages, state) => {
    const visible = messagesBefore(messages, revert);
    const result: Turn = { parts: [] };
    for (let i = visible.length - 1; i >= 0; i--) {
      const message = visible[i];
      if (isWaitingSteer(message)) continue;
      if (message.role === 'user') {
        result.start = message.time.created;
        break;
      }
      if (message.role === 'idle' && result.end === undefined) {
        result.end = message.time.created;
        result.outcome = message.outcome;
      }
      if (message.role !== 'assistant') continue;
      result.end ??= message.time.completed ?? 0;
      const parts = state.part[message.id] ?? [];
      for (let j = parts.length - 1; j >= 0; j--) {
        const part = parts[j];
        if (part.type !== 'tool' || isSessionNoticePart(part)) continue;
        result.parts.push(part);
        if (!result.write && part.state.status === 'completed' && isTodoWriteTool(part.tool)) result.write = part;
      }
    }
    result.parts.reverse();
    return result;
  }, sameTurn, true);

  if (!running && !revert && !turn.outcome && turn.start && idle && idle >= turn.start && outcome) {
    return { ...turn, running, end: idle, outcome };
  }
  return { ...turn, running };
}
