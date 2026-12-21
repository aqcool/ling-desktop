import path from 'node:path';
import { isRecord } from '../../shared/guards.js';
import { inlineImageUrl, type Turn } from '../opencode.js';
import { parseRow, present, string, timestamp, type Listing } from './jsonl.js';

export async function listZCode(home: string, include?: (key: string) => boolean): Promise<Listing> {
  const { DatabaseSync } = process.getBuiltinModule?.('node:sqlite') ?? await import('node:sqlite');
  const file = path.join(home, 'cli/db/db.sqlite');
  const index = path.join(home, 'v2/tasks-index.sqlite');
  const tasks = new Map<string, { title: string; archived: boolean; deleted: boolean }>();
  const result: Listing = { items: [], unreadable: 0 };
  const read = async (key: string) => {
    const db = new DatabaseSync(file, { readOnly: true });
    try {
      const turns = new Map<string, Turn>();
      const query = db.prepare(
        'SELECT m.id, m.data, m.time_created, p.data AS part FROM message m JOIN part p ON p.message_id = m.id ' +
        'JOIN session s ON s.id = m.session_id WHERE s.id = ? AND s.time_deleted IS NULL ' +
        'ORDER BY m.sequence, m.time_created, m.id, p.sequence, p.time_created, p.id',
      );
      for (const row of query.iterate(key)) {
        const part = parseRow(string(row.part));
        if (part.synthetic || part.ignored || (part.type !== 'text' && part.type !== 'file')) continue;
        const id = string(row.id);
        let turn = turns.get(id);
        if (!turn) {
          const meta = parseRow(string(row.data));
          if (meta.synthetic || meta.visibility === 'hidden' || (meta.role !== 'user' && meta.role !== 'assistant')) continue;
          const model = isRecord(meta.model) ? meta.model.modelID || meta.model.modelId : meta.model;
          turn = { role: meta.role, text: '', time: timestamp(row.time_created), model: string(meta.modelId || meta.modelID || model) };
          turns.set(id, turn);
        }
        if (part.type === 'text') turn.text += string(part.text);
        if (turn.role === 'user' && part.type === 'file') {
          (turn.files ??= []).push(...inlineImageUrl(part.url));
        }
      }
      return [...turns.values()].filter(turn => turn.text || turn.files?.length);
    } finally {
      db.close();
    }
  };
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const live = 'FROM session WHERE parent_id IS NULL AND time_deleted IS NULL';
    // The UI holds hashed IDs. Match just the keys before fetching either database's metadata.
    const params: string[] = [];
    if (include) {
      const keys: string[] = [];
      for (const row of db.prepare('SELECT id ' + live).iterate()) {
        const key = string(row.id);
        if (key && include(key)) keys.push(key);
      }
      if (!keys.length) return result;
      params.push(JSON.stringify(keys));
    }
    const selected = ' IN (SELECT value FROM json_each(?))';
    if (present(index)) {
      let tasksDb: import('node:sqlite').DatabaseSync | undefined;
      try {
        tasksDb = new DatabaseSync(index, { readOnly: true });
        const query = tasksDb.prepare('SELECT task_id, title, archived, deleted FROM tasks' + (include ? ' WHERE task_id' + selected : ''));
        for (const row of query.iterate(...params)) {
          tasks.set(string(row.task_id), { title: string(row.title), archived: !!row.archived, deleted: !!row.deleted });
        }
      } catch {
        // The CLI database also carries its own titles and deletion markers.
        result.unreadable++;
      } finally {
        tasksDb?.close();
      }
    }
    const query = db.prepare('SELECT id, title, directory, time_updated, time_archived ' + live + (include ? ' AND id' + selected : ''));
    for (const row of query.iterate(...params)) {
      const key = string(row.id);
      const task = tasks.get(key);
      if (!key || task?.deleted) continue;
      result.items.push({
        key, directory: string(row.directory), title: task?.title || string(row.title) || key,
        archived: !!row.time_archived || !!task?.archived, updated: timestamp(row.time_updated),
        read: () => read(key),
      });
    }
  } finally {
    db.close();
  }
  return result;
}
