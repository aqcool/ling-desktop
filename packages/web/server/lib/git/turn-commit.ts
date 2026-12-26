import { copyFile, mkdtemp, open, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { literalPathspec } from './directory-entry.js';
import { getRepositoryRoot, runGitCommand, withGitIndexMutationQueue } from './service.js';

const selection = z.object({
  file: z.string().min(1).refine(file => !file.includes('\0') && !file.includes('\\')
    && !path.isAbsolute(file) && !file.split('/').some(part => !part || part === '.' || part === '..' || part.toLowerCase() === '.git')),
  hunks: z.array(z.string().startsWith('@@ ')).min(1),
  selected: z.array(z.number().int().nonnegative()).min(1),
});
export const turnRequest = z.object({
  action: z.enum(['commit', 'revert']),
  message: z.string().trim().max(10000).optional(),
  files: z.array(selection).min(1).max(500),
  confirmed: z.array(z.string()).default([]),
});

function hunkInfo(hunk: string) {
  const header = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@[^\n]*\n/.exec(hunk);
  if (!header) throw new Error('Invalid turn diff');
  const lines = hunk.slice(header[0].length).replace(/\n$/, '').split('\n');
  const first = lines.findIndex(line => /^[+-]/.test(line));
  if (first < 0) throw new Error('Empty turn diff');
  const last = lines.findLastIndex(line => /^[+\\-]/.test(line));
  const changes = lines.slice(first, last + 1).join('\n');
  return {
    hunk,
    before: [Number(header[1]) + first, changes].join('\n'),
    after: [Number(header[2]) + first, changes].join('\n'),
  };
}

function splitDiff(diff: string, file: string) {
  const [header = '', ...current] = diff.split(/(?=^@@ )/m);
  if (!current.length || /^old mode |^new mode |^.*mode (120000|160000)|^index .* (120000|160000)$/m.test(header)
    || diff.match(/^diff --git /gm)?.length !== 1 || diff.includes('\uFFFD')) {
    throw new Error('No matching text changes in ' + file);
  }
  const hunks = current.map(hunkInfo);
  return {
    hunks,
    patch: (parts: typeof hunks) => parts.length ? header + parts.map(part => part.hunk).join('') : '',
  };
}

function reviewedPatch(diff: string, staged: string, file: z.infer<typeof selection>, revert: boolean) {
  const work = splitDiff(diff, file.file);
  const index = staged ? splitDiff(staged, file.file) : null;
  const expected = file.hunks.map(hunk => hunkInfo(hunk).after);
  const chosen = new Set(file.selected.map(position => expected[position]));
  const matches = work.hunks.filter(part => chosen.has(part.after));
  if (matches.length !== file.selected.length || chosen.size !== matches.length) {
    throw new Error('The selected changes no longer match ' + file.file);
  }
  const stagedKeys = new Set(index?.hunks.map(part => part.before));
  const selectedKeys = new Set(matches.map(part => part.before));
  const inIndex = index?.hunks.filter(part => selectedKeys.has(part.before)) ?? [];
  const expectedKeys = new Set(expected);
  return {
    patch: work.patch(matches),
    update: revert ? index?.patch(inIndex) : work.patch(matches.filter(part => !stagedKeys.has(part.before))),
    mixed: work.hunks.some(part => !expectedKeys.has(part.after)) || stagedKeys.size > inIndex.length,
  };
}

const exists = (file: string) => stat(file).then(() => true, error => {
  if (error.code === 'ENOENT') return false;
  throw error;
});

export async function applyTurn(directory: string, input: z.input<typeof turnRequest>) {
  const body = turnRequest.parse(input);
  if (body.action === 'commit' && !body.message) throw new Error('Commit message required');
  if (new Set(body.files.map(f => f.file)).size !== body.files.length) throw new Error('Duplicate files');
  const root = await getRepositoryRoot(directory);
  return withGitIndexMutationQueue(root, async () => {
    const git = async (args: string[], indexFile?: string, input?: string) => {
      const options: NonNullable<Parameters<typeof runGitCommand>[2]> = { local: true };
      if (indexFile !== undefined) options.indexFile = indexFile;
      if (input !== undefined) options.input = input;
      const result = await runGitCommand(root, args, options);
      if (!result.success) throw new Error(result.stderr.trim() || 'Git operation failed');
      return result.stdout;
    };
    const gitDir = (await git(['rev-parse', '--absolute-git-dir'])).trim();
    const index = path.resolve(root, (await git(['rev-parse', '--git-path', 'index'])).trim());
    const lock = index + '.lock';
    const temporary = await mkdtemp(path.join(gitDir, 'ling-turn-'));
    const clean = path.join(temporary, 'index');
    let ownsLock = false;
    try {
      const handle = await open(lock, 'wx');
      ownsLock = true;
      await handle.close();
      for (const marker of ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'rebase-apply', 'rebase-merge', 'sequencer']) {
        if (await exists(path.join(gitDir, marker))) throw new Error('Finish the active Git operation first');
      }
      await copyFile(index, lock);
      if (await git(['ls-files', '--unmerged'], lock)) throw new Error('Resolve conflicts first');
      const head = (await git(['rev-parse', '--verify', 'HEAD'])).trim();
      await git(['read-tree', head], clean);
      const diffArgs = ['diff', '--cached', '--no-ext-diff', '--no-textconv', '--no-color', '--no-renames',
        '--src-prefix=a/', '--dst-prefix=b/', '--unified=3', head, '--'];
      const patches: string[] = [];
      const updates: string[] = [];
      const mixed: string[] = [];
      for (const file of body.files) {
        const spec = literalPathspec(file.file);
        const args = [...diffArgs, spec];
        await git(['add', '--', spec], clean);
        const diff = await git(args, clean);
        const staged = await git(args, lock);
        const reviewed = reviewedPatch(diff, staged, file, body.action === 'revert');
        if (reviewed.mixed && !body.confirmed.includes(file.file)) mixed.push(file.file);
        patches.push(reviewed.patch);
        if (reviewed.update) updates.push(reviewed.update);
      }
      if (mixed.length) return { success: false, mixed };
      const apply = ['apply', '--cached', '--whitespace=nowarn', '-'];
      const patch = patches.join('');
      if (updates.length) {
        const update = body.action === 'revert' ? ['apply', '--cached', '--reverse', '-'] : apply;
        await git(update, lock, updates.join(''));
      }
      if ((await git(['rev-parse', 'HEAD'])).trim() !== head) throw new Error('HEAD changed during review');
      if (body.action === 'revert') {
        await git(['apply', '--reverse', '--whitespace=nowarn', '-'], undefined, patch);
      } else {
        await git(['read-tree', head], clean);
        await git(apply, clean, patch);
        await git(['commit', '--file=-'], clean, body.message);
      }
      if (updates.length) {
        try {
          await rename(lock, index);
          ownsLock = false;
        } catch {
          ownsLock = false;
          throw new Error('Git operation completed, but the prepared index could not be installed. It is saved in ' + lock);
        }
      }
      return { success: true };
    } finally {
      if (ownsLock) await rm(lock, { force: true });
      await rm(temporary, { force: true, recursive: true });
    }
  });
}
