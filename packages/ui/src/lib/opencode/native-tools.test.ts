import { expect, test } from 'bun:test';
import { activeTools, toolDetails } from './native-tools';

test('patch previews keep the diff but never open a path outside the active project', () => {
  const state = {
    status: 'completed' as const,
    metadata: {
      files: [
        { file: '/project/a.ts', patch: '+ok' },
        { file: '/other/b.ts', patch: '-no' },
      ],
    },
  };
  const files = toolDetails({ type: 'tool', name: 'opencode.patch:1', state }, '/project')?.files;
  expect(files?.map((row) => row.path)).toEqual(['a.ts', undefined]);
  expect(files?.[0].change?.patch).toBe('+ok');
  expect(toolDetails({ type: 'tool', name: 'ling_secret', state }, '/project')).toBeUndefined();
});

test('queued follow-ups do not hide a running nested command', () => {
  const state = {
    status: 'running' as const,
    metadata: {
      toolCalls: [
        { tool: 'shell', status: 'running' },
        { tool: 'read', status: 'completed' },
      ],
    },
  };
  expect(
    activeTools([
      { id: 'a', kind: 'assistant', text: '', parts: [{ type: 'tool', name: 'read', state }] },
      { id: 'q', kind: 'user', text: 'next' },
      { id: 'b', kind: 'assistant', text: '', parts: [{ type: 'tool', name: 'execute', state }] },
      { id: 'c', kind: 'queued', text: 'later' },
    ])
  ).toEqual(['shell']);
});

test('paths in tool metadata are literal host names, not links', () => {
  const preview = (root: string, path: string) =>
    toolDetails({ name: 'read', type: 'tool', state: { status: 'completed', input: { path } } }, root)?.files[0]?.path;
  expect(preview('/project', 'docs/a#b?%20.md')).toBe('docs/a#b?%20.md');
  expect(preview('C:\\repo', 'C:\\repo\\a.ts')).toBe('a.ts');
  expect(preview('C:\\repo', 'C:\\repo\\..\\a.ts')).toBeUndefined();
});
