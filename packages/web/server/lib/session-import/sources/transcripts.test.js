import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test } from 'vitest';
import { listCodex } from './codex.js';
import { listClaude } from './claude.js';

test('a broken title index leaves the rollout readable with a single copy of its images', async () => {
  const home = await mkdtemp(path.join(tmpdir(), 'ling-rollout-'));
  const key = '01234567-1234-1234-1234-123456789012';
  const folder = path.join(home, 'sessions', '2026', '01', '02');
  try {
    await mkdir(folder, { recursive: true });
    await writeFile(path.join(home, 'session_index.jsonl'), '{');
    const text = 'first\u2028second';
    const rows = [
      { type: 'session_meta', payload: { id: key, cwd: '/example' } },
      { type: 'event_msg', payload: { type: 'user_message', message: text } },
      { type: 'response_item', payload: { role: 'user', type: 'message', content: [
        null, { type: 'input_text', text }, { type: 'input_image', image_url: 'data:image/png;base64,YQ==' },
        { type: 'input_image', image_url: 42 },
      ] } },
    ];
    await writeFile(path.join(folder, key + '.jsonl'), rows.map((row) => JSON.stringify(row)).join('\r\n'));
    const { items } = await listCodex(home, () => true);
    expect(items[0].title).toBe('first second');
    expect(await items[0].read()).toEqual([
      { role: 'user', time: 0, text, files: [{ mime: 'image/png', data: 'YQ==', source: { type: 'inline' } }] },
    ]);
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});

test('Claude imports preserve timestamps and valid images when another block has invalid data', async () => {
  const home = await mkdtemp(path.join(tmpdir(), 'ling-claude-'));
  const folder = path.join(home, 'projects', 'project');
  try {
    await mkdir(folder, { recursive: true });
    const rows = [
      { uuid: '1', type: 'user', cwd: '/example', timestamp: 123, message: { content: [
        { type: 'image', source: { media_type: 'image/png', data: 42 } },
        { type: 'image', source: { media_type: 'image/jpeg', data: 'Yg==' } },
      ] } },
      { uuid: '2', parentUuid: '1', type: 'assistant', timestamp: '2025-01-01T00:00:00Z', message: { content: 'answer' } },
    ];
    await writeFile(path.join(folder, 'chat.jsonl'), rows.map((row) => JSON.stringify(row)).join('\n'));
    const { items } = await listClaude(home, () => true);
    expect(await items[0].read()).toMatchObject([
      { time: 123, files: [{ mime: 'image/jpeg', data: 'Yg==' }] },
      { time: Date.UTC(2025, 0, 1), text: 'answer' },
    ]);
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});
