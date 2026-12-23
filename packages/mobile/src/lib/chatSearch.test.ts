import { deepEqual, equal } from 'node:assert/strict';
import { test } from 'node:test';
import { locateChatQuote, quoteAt } from '../../../ui/src/lib/chatQuoteText.ts';
import { findMatches } from './chatSearch.ts';

test('literal matches retain each occurrence and UTF-16 offsets in one answer', () => {
  const line = { id: 'reply', kind: 'assistant' as const, text: '😀[x] and [X]' };
  deepEqual(
    findMatches([line], '[x]', false).map((row) => row.offset),
    [2, 10]
  );
  deepEqual(findMatches([line], '[x]', true), []);
});

test('a quote keeps its exact selected occurrence even in long repetitive logs', () => {
  const text = 'section '.repeat(300);
  const anchor = quoteAt(text, 202 * 8, 202 * 8 + 7);
  equal(locateChatQuote(text, anchor), 202 * 8);
  equal(locateChatQuote('section block section', { ...anchor, start: 0, prefix: '', suffix: '' }), null);
});
