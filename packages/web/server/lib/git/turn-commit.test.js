import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { expect, it } from 'vitest';
import { applyTurn } from './turn-commit.js';

const fixture = async (run) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ling-turn-'));
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' });
  const write = (name, text) => fs.writeFile(path.join(root, name), text);
  try {
    git('init', '-q');
    git('config', 'user.name', 'Test');
    git('config', 'user.email', 'test@example.invalid');
    git('config', 'commit.gpgsign', 'false');
    git('config', 'core.hooksPath', path.join(root, 'hooks'));
    const base = Array.from({ length: 45 }, (_, index) => 'line ' + index + '\n').join('');
    await write('a.txt', base);
    await write('other.txt', 'original\n');
    git('add', '.');
    git('commit', '-qm', 'Initial');
    await write('other.txt', 'staged\n');
    git('add', 'other.txt');
    await write('other.txt', 'later\n');
    const changed = base.replace('line 2\n', 'first\n').replace('line 25\n', 'second\n');
    await write('a.txt', changed);
    const hunks = git('diff', '--', 'a.txt').split(/(?=^@@ )/m).slice(1);
    const request = { action: 'commit', message: 'Only task', files: [{ file: 'a.txt', hunks, selected: [0] }] };
    await run({ root, git, write, base, changed, request });
    expect(git('show', ':other.txt')).toBe('staged\n');
    expect(await fs.readFile(path.join(root, 'other.txt'), 'utf8')).toBe('later\n');
  } finally {
    await fs.rm(root, { force: true, recursive: true });
  }
};

it('commits only one selected hunk, leaving the index and worktree deltas independent', () => fixture(async ({ root, git, request }) => {
  expect(await applyTurn(root, request)).toEqual({ success: true });
  expect(git('log', '-1', '--pretty=%s').trim()).toBe('Only task');
  expect(git('show', 'HEAD:a.txt')).toContain('first');
  expect(git('show', 'HEAD:other.txt')).toBe('original\n');
  expect(git('diff', '--cached', '--', 'a.txt')).toBe('');
  expect(git('diff', '--', 'a.txt')).toContain('+second');
}));

it('requires confirmation for other edits in the same file and preserves its staged lines', () => fixture(async ({ root, git, write, base, changed, request }) => {
  await write('a.txt', base.replace('line 40', 'staged'));
  git('add', 'a.txt');
  await write('a.txt', changed.replace('line 40', 'staged'));
  expect(await applyTurn(root, request)).toEqual({ success: false, mixed: ['a.txt'] });
  expect(await applyTurn(root, { ...request, confirmed: ['a.txt'] })).toEqual({ success: true });
  expect(git('show', 'HEAD:a.txt')).toContain('line 40');
  expect(git('diff', '--cached', '--', 'a.txt')).toContain('+staged');
  expect(git('diff', '--', 'a.txt')).toContain('+second');
}));

it('rejects stale, ambiguous or out-of-tree selections and never takes a foreign lock', () => fixture(async ({ root, git, write, base, request }) => {
  const head = git('rev-parse', 'HEAD');
  await write('a.txt', base.replace('line 2\n', 'revised\n'));
  await expect(applyTurn(root, request)).rejects.toThrow();
  request.files[0].file = '../outside';
  await expect(applyTurn(root, request)).rejects.toThrow();
  await write('.git/index.lock', 'owned');
  await expect(applyTurn(root, { ...request, files: [{ ...request.files[0], file: 'a.txt' }] })).rejects.toThrow();
  expect(await fs.readFile(path.join(root, '.git/index.lock'), 'utf8')).toBe('owned');
  expect(git('rev-parse', 'HEAD')).toBe(head);
}));

it('reverts only reviewed working changes without staging or moving HEAD', () => fixture(async ({ root, git, request }) => {
  const head = git('rev-parse', 'HEAD');
  await applyTurn(root, { ...request, action: 'revert' });
  expect(git('rev-parse', 'HEAD')).toBe(head);
  expect(git('diff', '--', 'a.txt')).not.toContain('+first');
  expect(git('diff', '--', 'a.txt')).toContain('+second');
}));

it.each(['commit', 'revert'])('%s preserves another staged hunk in the same file when the selection is staged', action => fixture(async ({ root, git, write, base, changed, request }) => {
  await write('a.txt', base.replace('line 2\n', 'first\n').replace('line 40', 'staged'));
  git('add', 'a.txt');
  await write('a.txt', changed.replace('line 40', 'staged'));
  expect(await applyTurn(root, { ...request, action })).toEqual({ success: false, mixed: ['a.txt'] });
  expect(await applyTurn(root, { ...request, action, confirmed: ['a.txt'] })).toEqual({ success: true });
  const final = action === 'commit' ? base.replace('line 2\n', 'first\n') : base;
  expect(git('show', 'HEAD:a.txt')).toBe(final);
  expect(git('show', ':a.txt')).toBe(final.replace('line 40', 'staged'));
  expect(await fs.readFile(path.join(root, 'a.txt'), 'utf8')).toBe(final.replace('line 40', 'staged').replace('line 25', 'second'));
}));

it('removes a staged selection from both places without a false mixed-file prompt', () => fixture(async ({ root, git, write, base, request }) => {
  await write('a.txt', base.replace('line 2\n', 'first\n'));
  git('add', 'a.txt');
  expect(await applyTurn(root, { ...request, action: 'revert' })).toEqual({ success: true });
  expect(git('show', ':a.txt')).toBe(base);
  expect(await fs.readFile(path.join(root, 'a.txt'), 'utf8')).toBe(base);
}));

it('supports a new text file, including a path containing spaces', () => fixture(async ({ root, git, write, request }) => {
  await write('a new.txt', 'new\n');
  request.files = [{ file: 'a new.txt', hunks: ['@@ -0,0 +1 @@\n+new\n'], selected: [0] }];
  await applyTurn(root, request);
  expect(git('show', 'HEAD:a new.txt')).toBe('new\n');
  expect(git('diff', '--cached', '--', 'a new.txt')).toBe('');
}));
