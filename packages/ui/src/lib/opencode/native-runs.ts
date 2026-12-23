import { z } from 'zod';
import type { ChatLine, HostSession } from './native-host';

export class FusionGate {
  private seen = new Set<string>();
  private waiting = new Map<string, number>();
  started(id: string) {
    this.seen.add(id);
    this.waiting.delete(id);
  }
  needsReceipt(item: HostSession) {
    return !this.seen.has(item.id) && item.outcome === 'succeeded' && !!item.time.idle;
  }
  // A short run can finish before the event stream connects. Only recover the exact prompt launched here.
  observeReceipt(item: HostSession, lines: ChatLine[], messageID: string) {
    if (!this.needsReceipt(item)) return;
    const index = lines.findIndex((line) => line.kind === 'user' && line.id === messageID);
    if (index < 0) return;
    for (const line of lines.slice(index + 1)) {
      if (line.kind === 'user' || line.kind === 'error') break;
      if (
        line.kind === 'assistant' &&
        line.time?.completed &&
        line.time.completed <= (item.time.idle ?? 0) &&
        line.text.trim()
      ) {
        this.started(item.id);
        return;
      }
    }
  }
  ready(items: HostSession[], active: Set<string>, parents: Set<string>) {
    let ready = items.length > 1;
    for (const item of items) {
      const id = item.id;
      if (active.has(id)) this.started(id);
      else if (parents.has(id)) this.waiting.set(id, item.time.idle ?? 0);
      if (
        !this.seen.has(id) ||
        active.has(id) ||
        parents.has(id) ||
        !item.outcome ||
        item.goal?.status === 'active' ||
        (item.time.idle ?? 0) <= (this.waiting.get(id) ?? -1)
      )
        ready = false;
    }
    return ready;
  }
}

const hash = z.string().regex(/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/);
const snapshot = z.object({ ref: z.string(), commit: hash, head: hash });

type Request = (directory: string, path: string, body?: { ref: string }) => Promise<unknown>;
export async function baseCommit(request: Request, directory: string) {
  return z.object({ latest: z.object({ hash }) }).parse(await request(directory, 'log?maxCount=1')).latest.hash;
}

export async function codeAttempts(
  request: Request,
  base: string,
  group: string,
  sources: HostSession[],
  context: number
) {
  hash.parse(base);
  z.uuid().parse(group);
  const attempts = [];
  let changed = false;
  for (const source of sources) {
    const ref = 'refs/ling/runs/' + group + '/' + source.id.replace(/[^A-Za-z0-9._-]+/g, '-');
    const result = snapshot.parse(await request(source.directory, 'worktrees/snapshot', { ref }));
    if (result.ref !== ref) throw new Error('Unexpected snapshot');
    const query = '?base=' + base + '&head=' + result.commit;
    const { files } = z
      .object({ files: z.array(z.object({ path: z.string() })) })
      .parse(await request(source.directory, 'range-files' + query));
    changed ||= !!files.length;
    attempts.push({ directory: source.directory, query, commit: result.commit, files: files.length });
  }
  if (!changed) return;
  // Keep the snapshot refs usable even when a diff exceeds the judge's input budget.
  const diffs: string[] = [];
  let remaining = Math.floor(context * 0.1);
  for (const attempt of attempts) {
    if (remaining <= 0) break;
    const { diff } = z
      .object({ diff: z.string() })
      .parse(await request(attempt.directory, 'range-diff' + attempt.query));
    remaining -= Math.max(diff.split('\n').length * 12, new TextEncoder().encode(diff).length);
    if (remaining < 0) break;
    diffs.push(diff);
  }
  return attempts.map(({ commit, files }, index) =>
    ['Snapshot: ' + commit, 'Changed files: ' + files, diffs.length === attempts.length ? diffs[index] : '']
      .filter(Boolean)
      .join('\n')
  );
}
