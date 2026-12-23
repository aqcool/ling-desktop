import { deepStrictEqual, equal } from 'node:assert/strict';
import { test } from 'node:test';
import { appItems, hostItems } from './preferences.ts';
import { current, initial, messageCount, update } from './demo.ts';

test('switching hosts restores each draft and selected session', () => {
  const phone = update(initial, { type: 'draft', text: 'local' });
  const mac = update(phone, { type: 'open', host: 'mac' });
  equal(current(mac).draft, '');
  const other = update(mac, { type: 'new' });
  const back = update(other, { type: 'open', host: 'phone' });
  equal(current(back).draft, 'local');
  equal(current(update(back, { type: 'open', host: 'mac' })).example, undefined);
  equal(update(back, { type: 'open', host: 'mac', index: 999 }), back);
});

test('handoff copies sent messages and leaves drafts, files and model on their owners', () => {
  const saved = update(initial, { type: 'save' });
  equal(update(saved, { type: 'save' }), saved);
  const sent = update(update(saved, { type: 'draft', text: '  hello ' }), { type: 'send' });
  const source = update(sent, { type: 'draft', text: 'private' });
  const moved = update(source, { type: 'move' });
  equal(moved.host, 'mac');
  deepStrictEqual(current(moved).messages, ['hello']);
  equal(current(moved).draft, '');
  equal(messageCount(current(moved)), 4);
  equal(moved.mac.model, initial.mac.model);
  deepStrictEqual(moved.mac.files, []);
  equal(moved.phone, source.phone);
  equal(moved.mac.sessions[0], initial.mac.sessions[0]);
});

test('blank messages stay unsent and new sessions never overwrite an existing draft', () => {
  const empty = update(initial, { type: 'draft', text: '  ' });
  equal(update(empty, { type: 'send' }), empty);
  const next = update(empty, { type: 'new' });
  equal(current(next).draft, '');
  equal(next.phone.sessions[0].draft, '  ');
});

test('a late plugin selection cannot change another host or session', () => {
  const action = { type: 'route', route: 'morning', host: 'phone', index: 0 } as const;
  equal(current(update(initial, action)).route, 'morning');
  const mac = update(initial, { type: 'move' });
  equal(update(mac, action), mac);
  const another = update(mac, { type: 'move' });
  equal(update(another, action), another);
  equal(current(another).route, 'sunset');
});

test('a destination renders a moved conversation using its own card preference', () => {
  const off = update(initial, { type: 'smart', enabled: false });
  const moved = update(off, { type: 'move' });
  equal(moved.phone.smart, false);
  equal(moved.mac.smart, true);
});

test('a disconnected or repeated handoff cannot create a second copy', () => {
  const move = { type: 'move', host: 'phone', index: 0 } as const;
  const offline = update(initial, { type: 'disconnect' });
  equal(update(offline, move), offline);
  const moved = update(update(offline, { type: 'reconnect' }), move);
  equal(moved.mac.sessions.length, initial.mac.sessions.length + 1);
  equal(update(moved, move), moved);
});

test('stopping the phone preserves its draft and leaves the computer available', () => {
  const draft = update(initial, { type: 'draft', text: 'local' });
  const stopped = update(draft, { type: 'app', patch: { engine: false } });
  equal(update(stopped, { type: 'send' }), stopped);
  equal(update(stopped, { type: 'save' }), stopped);
  const mac = update(stopped, { type: 'open', host: 'mac' });
  const sent = update(update(mac, { type: 'draft', text: 'remote' }), { type: 'send' });
  deepStrictEqual(current(sent).messages, ['remote']);
  equal(current(update(sent, { type: 'open', host: 'phone' })).draft, 'local');
});

test('a read-only host can decline a pending change but cannot approve or edit it', () => {
  const mac = update(initial, { type: 'open', host: 'mac', index: 1 });
  const locked = update(mac, { type: 'prefs', host: 'mac', patch: { readOnly: true } });
  const approval = { type: 'decide', host: 'mac', index: 1, decision: 'allowed' } as const;
  equal(update(locked, approval), locked);
  equal(update(locked, { type: 'note', text: 'ignored' }), locked);
  const declined = update(locked, { ...approval, decision: 'denied' });
  equal(current(declined).decision, 'denied');
  equal(update(declined, approval), declined);
});

test('withdrawing queued input never overwrites the current draft or attachment', () => {
  const scan = update(initial, { type: 'open', host: 'mac', index: 2 });
  const queued = update(update(scan, { type: 'draft', text: 'check names' }), { type: 'send' });
  const withdraw = { type: 'dequeue', index: 0 } as const;
  const attached = update(queued, { type: 'attach', name: 'design.md' });
  equal(update(attached, withdraw), attached);
  const draft = update(queued, { type: 'draft', text: 'in progress' });
  equal(update(draft, withdraw), draft);
  const restored = current(update(queued, withdraw));
  equal(restored.draft, 'check names');
  deepStrictEqual(restored.queue, []);
});

test('a blank session can be reused until it has a file or a draft', () => {
  const first = update(initial, { type: 'new' });
  const second = update(first, { type: 'new' });
  equal(second.phone.sessions.length, first.phone.sessions.length);
  const attached = update(second, { type: 'attach', name: 'list.md' });
  const next = update(attached, { type: 'new', draft: 'follow up' });
  equal(next.phone.sessions[second.phone.selected].attachment, 'list.md');
  equal(current(next).draft, 'follow up');
});

test('a model chosen before typing survives a new session, but blank slots follow host defaults', () => {
  const empty = update(initial, { type: 'new' });
  const choice = { model: 'DeepSeek V4 Pro', agent: 'plan', effort: 'high' } as const;
  const configured = update(empty, { type: 'choice', choice });
  const another = update(configured, { type: 'new' });
  deepStrictEqual(another.phone.sessions[empty.phone.selected].choice, choice);
  equal(current(another).choice, undefined);
  const changed = update(another, { type: 'defaults', choice });
  equal(current(changed).choice, undefined);
  equal(changed.phone.model, choice.model);
});

test('mobile settings navigation and search exclude session approvals on both hosts', () => {
  const pages = new Set<string>([...hostItems, ...appItems]);
  equal(pages.has('permissions'), false);
  equal(pages.has('approvals'), false);
});
