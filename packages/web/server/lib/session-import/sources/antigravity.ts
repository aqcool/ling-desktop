import path from 'node:path';
import { listTranscripts, present, rows, string, timestamp, type Listing, type Row } from './jsonl.js';
import type { Turn } from '../opencode.js';

export const antigravityRoots = ['antigravity', 'antigravity-ide', 'antigravity-cli'];

function userText(row: Row) {
  if (row.type !== 'USER_INPUT') return '';
  const text = string(row.content);
  const start = text.indexOf('<USER_REQUEST>');
  return (start < 0 ? text : text.slice(start + '<USER_REQUEST>'.length))
    .split(/<\/USER_REQUEST>|<ADDITIONAL_METADATA>/, 1)[0]?.trim() || '';
}

export async function listAntigravity(home: string, include: (key: string) => boolean) {
  const result: Listing = { items: [], unreadable: 0 };
  for (const app of antigravityRoots) {
    const root = path.join(home, app, 'brain');
    if (!present(root)) continue;
    const listing = await listTranscripts(root, {
      include,
      descend: relative => /^[^/]+(?:\/\.system_generated(?:\/logs)?)?$/.test(relative),
      match(name) {
        const key = /^([^/]+)\/\.system_generated\/logs\/transcript(?:_full)?\.jsonl$/.exec(name)?.[1];
        if (key && name.endsWith('_full.jsonl') && present(path.join(root, path.dirname(name), 'transcript.jsonl'))) return;
        return key;
      },
      async header(file) {
        let title = '';
        let directory = '';
        for await (const row of rows(file)) {
          title ||= userText(row);
          if (row.type === 'SYSTEM_MESSAGE') {
            directory ||= /(?:^|\]\s*)Workspace:\s*([^\r\n]+)/m.exec(string(row.content))?.[1]?.trim() || '';
          }
          if (title && (directory || row.type === 'PLANNER_RESPONSE')) break;
        }
        return { title, directory, subagent: !title };
      },
      async read(file) {
        const full = path.join(path.dirname(file), 'transcript_full.jsonl');
        const turns: Turn[] = [];
        for await (const row of rows(present(full) ? full : file)) {
          const time = timestamp(row.created_at);
          const text = userText(row);
          if (text) turns.push({ role: 'user', text, time });
          if (row.type === 'PLANNER_RESPONSE' && string(row.content)) {
            turns.push({ role: 'assistant', text: string(row.content), time, model: string(row.model) });
          }
        }
        return turns;
      },
    });
    result.items.push(...listing.items);
    result.unreadable += listing.unreadable;
  }
  return result;
}
