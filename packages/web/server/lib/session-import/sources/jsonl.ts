import { constants, statSync, type ReadStream } from 'node:fs';
import { open, readdir, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import type { SQLOutputValue } from 'node:sqlite';
import { isNumber, isRecord, isString } from '../../shared/object-guards.js';
import type { JsonObject, JsonValue } from '../../shared/json-values.js';
import type { Conversation, Turn } from '../opencode.js';

export type Row = JsonObject;
type Field = JsonValue | SQLOutputValue | undefined;
export type Listing = { items: Conversation[]; unreadable: number };

export function present(file: string) {
  try {
    return Boolean(statSync(file, { throwIfNoEntry: false }));
  } catch {
    return true;
  }
}

export const string = (value: Field) => isString(value) ? value : '';
export const timestamp = (value: Field) => isNumber(value) && Number.isFinite(new Date(value).getTime())
  ? value : Date.parse(string(value)) || 0;

export function parseRow(line: string): Row {
  const parsed: JsonValue = JSON.parse(line);
  if (!isRecord(parsed)) throw new Error('Invalid transcript row');
  return parsed;
}

export class TranscriptParseError extends Error {
  readonly line: number;

  constructor(line: number) {
    super('Invalid transcript record at line ' + line);
    this.name = 'TranscriptParseError';
    this.line = line;
  }
}

async function* transcriptLines(stream: ReadStream) {
  let pending = '';
  for await (const chunk of stream) {
    const [first = '', ...rest] = String(chunk).split('\n');
    pending += first;
    for (const part of rest) {
      yield pending.endsWith('\r') ? pending.slice(0, -1) : pending;
      pending = part;
    }
  }
  if (pending) yield pending;
}

export async function* rows(file: string, preview = false) {
  const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  const stream = handle.createReadStream({ autoClose: false, encoding: 'utf8' });
  try {
    if (!(await handle.stat()).isFile()) throw new Error('Expected a transcript file');
    let size = 0;
    let lineNumber = 0;
    for await (const line of transcriptLines(stream)) {
      lineNumber++;
      if (!line.trim()) continue;
      let row: Row;
      try {
        row = parseRow(line);
      } catch {
        throw new TranscriptParseError(lineNumber);
      }
      yield row;
      size += line.length;
      if (preview && size >= 128 * 1024) break;
    }
  } finally {
    stream.destroy();
    await handle.close();
  }
}

type Header = { title: string; directory: string; subagent?: boolean; archived?: boolean };
type TranscriptReader = {
  descend: (relative: string) => boolean;
  include: (key: string) => boolean;
  match: (relative: string) => string | undefined;
  header: (file: string, key: string) => Promise<Header>;
  read: (file: string, key: string) => Promise<Turn[]>;
};

export async function listTranscripts(root: string, reader: TranscriptReader): Promise<Listing> {
  const listing: Listing = { items: [], unreadable: 0 };
  const base = await realpath(root).catch(() => null);
  if (!base) return { items: [], unreadable: 1 };
  const visit = async (folder: string, depth: number): Promise<void> => {
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      const file = path.join(folder, entry.name);
      try {
        const relative = path.relative(base, file).split(path.sep).join('/');
        if (entry.isDirectory() && depth > 0 && reader.descend(relative)) {
          await visit(file, depth - 1);
          continue;
        }
        if (!entry.isFile() || !file.endsWith('.jsonl')) continue;
        const key = reader.match(relative);
        if (!key || !reader.include(key)) continue;
        const { mtimeMs, size } = await stat(file);
        if (!size) continue;
        const summary = await reader.header(file, key);
        if (summary.subagent) continue;
        listing.items.push({
          key, directory: summary.directory, archived: Boolean(summary.archived),
          title: summary.title.trim().replace(/\s+/g, ' ').slice(0, 160) || key,
          updated: Math.floor(mtimeMs),
          read: async () => {
            if (await realpath(file) !== file) throw new Error('Transcript path changed');
            return reader.read(file, key);
          },
        });
      } catch {
        listing.unreadable++;
      }
    }
  };
  await visit(base, 4).catch(() => { listing.unreadable++; });
  return listing;
}
