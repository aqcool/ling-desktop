import { createHash } from 'node:crypto';
import { isString } from '../shared/guards.js';
import type { JsonValue } from '../shared/json-values.js';
import type { SessionClient } from '../ling-sessions/opencode-client-contract.js';

export interface Image {
  data: string;
  mime: string;
  source: { type: 'inline' };
}

export interface Turn {
  role: 'user' | 'assistant';
  text: string;
  time: number;
  model?: string;
  files?: Image[];
}

export interface Conversation {
  key: string;
  title: string;
  directory: string;
  updated: number;
  archived: boolean;
  read: () => Promise<Turn[]>;
}

export function inlineImage(mime: JsonValue | undefined, data: JsonValue | undefined): Image[] {
  if (!isString(mime) || !/^image\/(png|jpeg|webp|gif)$/i.test(mime)
    || !isString(data) || !data || data.length % 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(data)) return [];
  return [{ mime, data, source: { type: 'inline' } }];
}

export function inlineImageUrl(url: JsonValue | undefined): Image[] {
  if (!isString(url)) return [];
  const prefix = /^data:(image\/\w+);base64,/.exec(url);
  return prefix ? inlineImage(prefix[1], url.slice(prefix[0].length)) : [];
}

export function importId(source: string, key: string) {
  return 'ses_' + createHash('sha256').update(source + '\0' + key).digest('hex').slice(0, 26);
}

export async function importConversation(client: SessionClient, directory: string, source: string, item: Conversation) {
  const id = importId(source, item.key);
  const turns = await item.read();
  if (!turns.length) throw new Error('No readable messages');
  const now = Date.now();
  const location = { directory };
  const messages = turns.map((turn, index) => {
    const created = turn.time || item.updated || now;
    const messageId = 'msg_' + id.slice(4) + '_' + index.toString().padStart(8, '0');
    if (turn.role === 'user') {
      return { id: messageId, type: 'user', time: { created }, text: turn.text, files: turn.files };
    }
    return {
      id: messageId, type: 'assistant', time: { created, completed: created },
      agent: source, model: { providerID: source, id: turn.model || source },
      content: [{ type: 'text', text: turn.text }], finish: 'stop',
    };
  });
  const info = {
    id, projectID: 'global', location, title: item.title,
    time: { created: messages[0]?.time.created ?? now, updated: now },
    cost: 0, tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
    metadata: { ling: { importedFrom: { source, sessionId: item.key, importedAt: now } } },
  };
  const saved = await client.experimental.session.import({ info, location, messages });
  if (saved.id !== id) throw new Error('Unexpected imported session');
}
