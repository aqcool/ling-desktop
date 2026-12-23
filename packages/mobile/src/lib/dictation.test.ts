import { deepEqual, equal } from 'node:assert/strict';
import { test } from 'node:test';
import { insertTranscript } from './dictation.ts';

test('only a final dictation into an empty draft can send automatically', () => {
  const result = { status: 'ok', text: '  hello  ' } as const;
  deepEqual(insertTranscript(result, '', true), { text: 'hello', send: true });
  deepEqual(insertTranscript(result, '', false), { text: 'hello', send: false });
  deepEqual(insertTranscript(result, 'draft', true), { text: 'draft hello', send: false });
  deepEqual(insertTranscript(result, 'draft\n', true), { text: 'draft\nhello', send: false });
  deepEqual(insertTranscript({ ...result, status: 'partial' }, '', true), { text: 'hello', send: false });
  equal(insertTranscript({ ...result, status: 'cancelled' }, 'draft', true), undefined);
  equal(insertTranscript({ ...result, text: ' ' }, 'draft', true), undefined);
});
