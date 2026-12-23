import { z } from 'zod';
import type { ChatLine, HostSession } from './native-host';
import { toOpenCodeDirectory } from './directory-headers';

const id = z.string().min(1);
const row = z.object({
  id,
  text: z.string(),
  content: z.string(),
  clientKey: id.optional(),
  attachments: z.array(z.object({ filename: z.string() })),
  contextPreview: z.string().optional(),
  action: z.literal('compact').optional(),
  goal: z.object({}).optional(),
  scheduledTask: z.object({}).optional(),
  skills: z.array(id).optional(),
  agentMention: id.optional(),
});
const session = z.object({ sessionId: id, directory: z.string(), sendingId: id.nullable(), items: row.array() });
const snapshot = z.object({ revision: z.number(), sessions: z.array(z.object({ sessionId: id }).passthrough()) });
const receipt = z.object({ revision: z.number(), session });
type Target = Pick<HostSession, 'id' | 'directory'>;
export type QueuedMessage = {
  id: string;
  clientKey?: string;
  sending: boolean;
  editable: boolean;
  compact: boolean;
  order: string[];
  up: boolean;
  down: boolean;
};
function scoped(target: Target, value: z.output<typeof session>) {
  if (
    value.sessionId !== target.id ||
    (value.items.length && toOpenCodeDirectory(value.directory) !== toOpenCodeDirectory(target.directory))
  )
    throw new Error('Message queue moved');
  const ids = value.items.map((item) => item.id);
  if (new Set(ids).size !== ids.length || (value.sendingId && !ids.includes(value.sendingId)))
    throw new Error('Inconsistent message queue');
  return ids;
}

export function queuedLines(target: Target, value: unknown): ChatLine[] {
  const matches = snapshot.parse(value).sessions.filter((s) => s.sessionId === target.id);
  if (!matches.length) return [];
  if (matches.length !== 1) throw new Error('Ambiguous message queue');
  const queue = session.parse(matches[0]);
  const order = scoped(target, queue);
  return queue.items.map((entry, index) => {
    const sending = queue.sendingId === entry.id;
    const text = entry.content || entry.text;
    return {
      id: 'queue:' + entry.id,
      kind: 'queued',
      text: [text, entry.contextPreview, ...entry.attachments.map((file) => file.filename)].filter(Boolean).join('\n'),
      queued: {
        id: entry.id,
        clientKey: entry.clientKey,
        sending,
        order,
        compact: !!entry.action,
        // Public snapshots omit instructions and original attachment bodies.
        editable:
          !sending &&
          !!entry.clientKey?.startsWith('mobile_msg_') &&
          !entry.action &&
          !entry.scheduledTask &&
          !entry.goal &&
          !entry.agentMention &&
          !entry.skills?.length &&
          !entry.attachments.length &&
          !entry.contextPreview &&
          text === entry.text,
        up: !sending && index > 0 && order[index - 1] !== queue.sendingId,
        down: !sending && index + 1 < order.length && order[index + 1] !== queue.sendingId,
      },
    };
  });
}

export function queueReceipt(target: Target, value: unknown) {
  const parsed = receipt.extend({ itemId: id.nullish() }).parse(value);
  return { order: scoped(target, parsed.session), itemId: parsed.itemId };
}
export function shiftQueue(entry: QueuedMessage, direction: 'up' | 'down') {
  const next = entry.order.slice();
  const index = next.indexOf(entry.id);
  const to = index + (direction === 'up' ? -1 : 1);
  if (!entry[direction] || index < 0 || to < 0 || to >= next.length) throw new Error('Invalid queue position');
  next.splice(index, 1);
  next.splice(to, 0, entry.id);
  return next;
}
