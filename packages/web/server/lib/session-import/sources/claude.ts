import path from 'node:path';
import { isRecord } from '../../shared/guards.js';
import { inlineImage, type Image, type Turn } from '../opencode.js';
import { listTranscripts, rows, string, timestamp, type Row } from './jsonl.js';

function message(row: Row): Turn | null {
  if ((row.type !== 'user' && row.type !== 'assistant') || row.isMeta || !isRecord(row.message)) return null;
  const { content, model } = row.message;
  const files: Image[] = [];
  const parts: string[] = [];
  if (typeof content === 'string') parts.push(content);
  if (Array.isArray(content)) {
    for (const block of content) {
      if (!isRecord(block)) continue;
      if (block.type === 'text') parts.push(string(block.text));
      if (block.type === 'image' && row.type === 'user' && isRecord(block.source)) {
        files.push(...inlineImage(block.source.media_type, block.source.data));
      }
    }
  }
  const text = parts.join('\n');
  if ((!text && !files.length) || /^<(?:local-command-|command-name>|system-reminder>)/.test(text)) return null;
  return { role: row.type, text, time: timestamp(row.timestamp), files, model: string(model) };
}

export function listClaude(home: string, include: (key: string) => boolean) {
  return listTranscripts(path.join(home, 'projects'), {
    include,
    descend: relative => !relative.includes('/'),
    match: name => /^[^/]+\/([^/]+)\.jsonl$/.exec(name)?.[1],
    async header(file, key) {
      let title = '';
      let directory = '';
      for await (const row of rows(file, true)) {
        if (row.sessionId && row.sessionId !== key) continue;
        if (row.isSidechain || row.teamName) {
          if (!directory && !title) return { subagent: true, title, directory };
          continue;
        }
        directory ||= string(row.cwd);
        if (row.type === 'user') title ||= message(row)?.text || '';
        if (row.customTitle || row.aiTitle) title = string(row.customTitle || row.aiTitle);
      }
      return { title, directory };
    },
    async read(file) {
      // Follow the selected branch through tool and progress records, including rows with no visible text.
      const nodes = new Map<string, { parent: string; turn: Turn | null }>();
      let leaf = '';
      for await (const row of rows(file)) {
        const id = string(row.uuid);
        if (id && !row.isSidechain) {
          nodes.set(id, { parent: string(row.parentUuid), turn: message(row) });
          if (row.type === 'assistant' || row.type === 'user') leaf = id;
        }
        if (row.leafUuid && nodes.has(string(row.leafUuid))) leaf = string(row.leafUuid);
      }
      const turns: Turn[] = [];
      while (leaf) {
        const current = nodes.get(leaf);
        if (!current) break;
        nodes.delete(leaf);
        if (current.turn) turns.push(current.turn);
        leaf = current.parent;
      }
      return turns.reverse();
    },
  });
}
