import { deepEqual, equal } from 'node:assert/strict';
import { test } from 'node:test';
import { chatFilePath, chatTarget } from './chatLinks.ts';

test('chat links distinguish local session jumps from external links', () => {
  deepEqual(chatTarget('ling://session/ses_3?message=msg_2'), { jump: 'ses_3', message: 'msg_2' });
  equal(chatTarget('ling://session/ses_3?message=msg_2&host=untrusted'), undefined);
  equal(chatTarget('https://elsewhere.example/session/ses_3'), undefined);
});

test('reply file previews cannot escape the current project', () => {
  equal(chatFilePath('/work', 'file:///work/src/a%20b.ts#L4'), 'src/a b.ts');
  equal(chatFilePath('/work', './a.ts'), 'a.ts');
  for (const path of [
    '%2e%2e/a',
    'file:///work2/a',
    '//external/x',
    '%2Froot',
    'https://example.org',
    'a\\..\\b',
    'file://host/work/a',
  ])
    equal(chatFilePath('/work', path), undefined);
});
