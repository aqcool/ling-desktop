import { test } from 'node:test';
import { deepEqual } from 'node:assert/strict';
import { shareRows, selectedRows } from './chatSelection.ts';

test('selection joins one full answer, keeps quotes, and excludes reasoning and tool output', () => {
  const rows = shareRows([
    {
      kind: 'event',
      id: 'ref',
      text: 'ref',
      reference: {
        type: 'reference',
        name: 'quote',
        text: 'excerpt',
        payload: { kind: 'chat-quote', messageId: 'old', quote: 'excerpt', text: 'note' },
      },
    },
    { kind: 'user', id: 'q', text: 'why' },
    {
      kind: 'assistant',
      id: 'a',
      text: 'first',
      parts: [
        { type: 'text', text: 'first' },
        { type: 'reasoning', text: 'private' },
      ],
    },
    {
      kind: 'assistant',
      id: 'b',
      text: '',
      parts: [
        { type: 'tool', name: 'read', state: { status: 'completed', content: [{ type: 'text', text: 'file' }] } },
      ],
    },
    { kind: 'assistant', id: 'c', text: 'last' },
  ]);
  deepEqual(
    rows.map((r) => (r.unit.kind === 'prompt' ? r.unit.text : r.unit.segments)),
    ['> excerpt\n\nnote\n\nwhy', ['first', 'last']]
  );
  deepEqual(rows[1].ids, ['a', 'b', 'c']);
  deepEqual(selectedRows(rows, ['prompt:q', 'answer:q'], rows.slice(1)), rows.slice(1));
});

test('an earlier quote returned after its prompt stays there and a notice can open a separate answer', () => {
  const rows = shareRows([
    { kind: 'user', id: 'b', text: 'first' },
    {
      kind: 'event',
      event: 'synthetic',
      id: 'a',
      text: 'ref',
      reference: {
        type: 'reference',
        name: 'quote',
        text: 'excerpt',
        payload: { kind: 'chat-quote', messageId: 'old', quote: 'excerpt', text: '' },
      },
    },
    { kind: 'assistant', id: 'c', turnEnd: true, text: 'answer' },
    { kind: 'event', id: 'd', event: 'synthetic', text: 'done' },
    { kind: 'assistant', id: 'e', text: 'other answer' },
    { kind: 'user', id: 'f', text: 'second' },
  ]);
  deepEqual(
    rows.map((r) => (r.unit.kind === 'prompt' ? r.unit.text : r.unit.segments)),
    ['> excerpt\n\nfirst', ['answer'], ['other answer'], 'second']
  );
});

test('attachments changed under the same message cannot be exported from a stale selection', () => {
  const prompt = (data: string) =>
    shareRows([{ id: 'q', kind: 'user', text: 'same', attachments: [{ name: 'image.png', mime: 'image/png', data }] }]);
  deepEqual(selectedRows(prompt('first'), ['prompt:q'], prompt('second')), []);
});
