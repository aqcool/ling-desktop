import { expect, test } from 'bun:test';
import { FusionGate, codeAttempts } from './native-runs';
import type { HostSession } from './native-host';

const session = (id: string): HostSession => ({
  id,
  directory: '/repo/' + id,
  time: { idle: 10 },
  outcome: 'succeeded',
});

test('fusion requires each submitted lane and waits for the parent to resume after child activity', () => {
  const gate = new FusionGate();
  const rows = [session('a'), session('b')];
  gate.started('a');
  const history = [
    { id: 'ask', kind: 'user' as const, text: 'question' },
    { id: 'answer', kind: 'assistant' as const, text: 'answer', time: { created: 4, completed: 9 } },
  ];
  gate.observeReceipt(rows[1], history, 'other');
  expect(gate.ready(rows, new Set(), new Set())).toBe(false);
  gate.observeReceipt(rows[1], history, 'ask');
  expect(gate.ready(rows, new Set(), new Set(['a']))).toBe(false);
  expect(gate.ready(rows, new Set(), new Set())).toBe(false);
  expect(gate.ready(rows, new Set(['a']), new Set())).toBe(false);
  rows[0].time.idle = 12;
  expect(gate.ready(rows, new Set(), new Set())).toBe(true);
});

test('code fusion uses the launch commit and keeps every snapshot when inline diffs do not fit', async () => {
  const base = 'a'.repeat(40);
  const refs: string[] = [];
  const group = '061c1359-1aed-4247-911a-96c299ed81d7';
  const result = await codeAttempts(
    async (dir, path, body) => {
      if (body) {
        refs.push(body.ref);
        return { ref: body.ref, head: 'b'.repeat(40), commit: dir.endsWith('/a') ? 'c'.repeat(40) : 'd'.repeat(40) };
      }
      expect(path).toContain('base=' + base);
      return path.startsWith('range-files') ? { files: [{ path: 'readme' }] } : { diff: 'omitted' };
    },
    base,
    group,
    [session('a'), session('b')],
    20
  );
  expect(refs).toEqual(['refs/ling/runs/' + group + '/a', 'refs/ling/runs/' + group + '/b']);
  expect(result?.[0]).toContain('c'.repeat(40));
  expect(result?.[1]).toContain('d'.repeat(40));
  expect(result?.join('')).not.toContain('omitted');
});
