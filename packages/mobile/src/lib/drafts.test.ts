import { equal } from 'node:assert/strict';
import { test } from 'node:test';
import { Drafts } from './drafts.ts';

test('a missing receipt keeps the same ID until inbox or history confirms the prompt', () => {
  const drafts = new Drafts();
  drafts.write('first', 'hello');
  equal(drafts.hasDrafts, true);
  drafts.submit('first', () => 'm1');
  equal(drafts.submit('first', () => 'm2')?.id, 'm1');
  equal(drafts.reconcile('first', [{ kind: 'assistant', id: 'm1' }]), false);
  equal(drafts.reconcile('first', [{ kind: 'queued', id: 'm1' }]), true);
  equal(drafts.read('first'), '');
  equal(drafts.hasDrafts, false);
});

test('late receipts cannot remove a replacement draft', () => {
  const drafts = new Drafts();
  drafts.write('first', 'hello');
  drafts.submit('first', () => 'm1');
  drafts.write('first', 'next');
  equal(drafts.confirm('first', 'm1'), false);
  equal(drafts.read('first'), 'next');
});

test('first send moves the pending ID and attachment to the created session before leaving', () => {
  const drafts = new Drafts();
  drafts.write('new:/work', 'review');
  drafts.attach('new:/work', { type: 'file', path: 'draft.txt' });
  drafts.submit('new:/work', () => 'm1');
  drafts.move('new:/work', 'created');
  equal(drafts.read('new:/work'), '');
  equal(drafts.attachments('new:/work').length, 0);
  equal(drafts.attachments('created')[0]?.type, 'file');
  equal(drafts.submit('created', () => 'm2')?.id, 'm1');
  equal(drafts.reconcile('created', [{ kind: 'user', id: 'm1' }]), true);
  equal(drafts.hasDrafts, false);
});

test('a new attachment survives an earlier message receipt', () => {
  const drafts = new Drafts();
  drafts.write('s', 'review');
  drafts.submit('s', () => 'a');
  drafts.attach('s', { type: 'skill', id: 'review', name: 'Review' });
  equal(drafts.confirm('s', 'a'), false);
  drafts.attach('s', { type: 'file', path: 'README.md' });
  equal(drafts.attachments('s').length, 2);
  equal(drafts.attachments('s')[0]?.type, 'skill');
  equal(drafts.submit('s', () => 'b')?.id, 'b');
});

test('delayed session creation and command confirmation stay bound to the original prompt and files', () => {
  const drafts = new Drafts();
  drafts.write('new', '/review');
  const original = drafts.snapshot('new');
  drafts.move('new', 'created');
  equal(drafts.snapshot('created'), original);
  drafts.submit('created', () => 'command');
  drafts.commandFailed('created', 'command');
  equal(drafts.commandUnknown('created'), true);
  drafts.attach('created', { type: 'file', path: 'other' });
  equal(drafts.snapshot('created') === original, false);
  equal(drafts.commandUnknown('created'), false);
  equal(drafts.confirm('created', 'command'), false);
});

test('phone restart preserves attachments and uncertain commands until the matching receipt', () => {
  const disk = new Map<string, import('./drafts.ts').Draft>();
  const open = () =>
    new Drafts({
      read: (key) => disk.get(key),
      write: (key, draft) => {
        if (draft) disk.set(key, structuredClone(draft));
        else disk.delete(key);
        return true;
      },
    });
  const first = open();
  first.write('new', '/review', [{ type: 'file', path: 'work.txt' }]);
  first.move('new', 's');
  first.submit('s', () => 'm', true);
  const second = open();
  equal(second.read('new'), '');
  equal(second.commandUnknown('s'), true);
  equal(second.attachments('s').length, 1);
  equal(second.reconcile('s', [{ kind: 'user', id: 'other' }]), false);
  equal(second.pending('s'), 'm');
  equal(second.reconcile('s', [{ kind: 'queued', id: 'm' }]), true);
  equal(open().read('s'), '');
});

test('a failed destination write leaves the original draft intact', () => {
  const draft = { text: 'keep', attachments: [] };
  const saved: string[] = [];
  const drafts = new Drafts({
    read: (key) => (key === 'new' ? draft : undefined),
    write: (key) => {
      saved.push(key);
      return false;
    },
  });
  let failed = false;
  try {
    drafts.move('new', 's');
  } catch {
    failed = true;
  }
  equal(failed, true);
  equal(drafts.read('new'), 'keep');
  equal(saved.join(','), 's');
});
