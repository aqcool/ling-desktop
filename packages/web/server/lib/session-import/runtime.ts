import os from 'node:os';
import path from 'node:path';
import { z } from 'zod';
import type { SessionClient } from '../ling-sessions/opencode-client-contract.js';
import { importConversation, importId, type Conversation } from './opencode.js';
import { antigravityRoots, listAntigravity } from './sources/antigravity.js';
import { present, TranscriptParseError } from './sources/jsonl.js';
import { listClaude } from './sources/claude.js';
import { listCodex } from './sources/codex.js';
import { listZCode } from './sources/zcode.js';

export const sourceSchema = z.enum(['codex', 'antigravity', 'claude', 'zcode']);
type Source = z.infer<typeof sourceSchema>;

export async function discover(source: Source | undefined, claudeDir: string | undefined, selected?: Set<string>) {
  const home = os.homedir();
  const codex = process.env.CODEX_HOME || path.join(home, '.codex');
  const claude = claudeDir || path.join(home, '.claude');
  const gemini = path.join(home, '.gemini');
  const zcode = path.join(home, '.zcode');
  const available = {
    codex: ['sessions', 'archived_sessions'].some(dir => present(path.join(codex, dir))),
    antigravity: antigravityRoots.some(dir => present(path.join(gemini, dir, 'brain'))),
    claude: present(path.join(claude, 'projects')),
    zcode: present(path.join(zcode, 'cli/db/db.sqlite')),
  };
  const sources = sourceSchema.options.filter(name => available[name]);
  const active = source ?? sources[0] ?? 'codex';
  const items = new Map<string, Conversation>();
  if (!available[active]) return { sources, active, items, unreadable: 0 };
  const include = (key: string) => !selected || selected.has(importId(active, key));
  const load = {
    codex: () => listCodex(codex, include),
    claude: () => listClaude(claude, include),
    antigravity: () => listAntigravity(gemini, include),
    zcode: () => listZCode(zcode, selected ? include : undefined),
  };
  const { items: found, unreadable } = await load[active]();
  for (const item of found) {
    const id = importId(active, item.key);
    if (!items.has(id)) items.set(id, item);
  }
  return { sources, active, items, unreadable };
}

export async function importSelected(
  source: Source, items: Map<string, Conversation>, ids: Set<string>, directory: string,
  client: SessionClient, canContinue: () => boolean,
) {
  const imported: string[] = [];
  const skipped: string[] = [];
  const failed: string[] = [];
  const invalidLines: Record<string, number> = {};
  for (const id of ids) {
    const item = items.get(id);
    if (!item || !canContinue()) {
      failed.push(id);
      continue;
    }
    try {
      await importConversation(client, directory, source, item);
      imported.push(id);
    } catch (error) {
      // A racing import or a lost response can leave a complete copy. Never overwrite it.
      const existing = await client.session.get({ sessionID: id }).catch(() => null);
      if (existing?.id === id) {
        skipped.push(id);
        continue;
      }
      failed.push(id);
      // Parser messages can contain excerpts of the conversation.
      if (error instanceof TranscriptParseError) invalidLines[id] = error.line;
      console.warn('[session-import] Import failed', {
        source, line: invalidLines[id], error: error instanceof Error ? error.name : 'UnknownError',
      });
    }
  }
  return { imported, skipped, failed, invalidLines };
}
