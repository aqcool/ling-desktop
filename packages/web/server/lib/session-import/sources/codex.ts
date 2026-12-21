import path from 'node:path';
import { isRecord } from '../../shared/guards.js';
import { inlineImageUrl, type Turn } from '../opencode.js';
import { listTranscripts, present, rows, string, timestamp, type Listing, type Row } from './jsonl.js';

const uuid = /([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})\.jsonl$/i;

export async function listCodex(home: string, include: (key: string) => boolean) {
  const titles = new Map<string, string>();
  const index = path.join(home, 'session_index.jsonl');
  if (present(index)) {
    try {
      for await (const row of rows(index)) {
        if (row.id && row.thread_name) titles.set(string(row.id), string(row.thread_name));
      }
    } catch { /* Rollouts carry their own title fallback. */ }
  }
  const result: Listing = { items: [], unreadable: 0 };
  for (const folder of ['sessions', 'archived_sessions']) {
    const root = path.join(home, folder);
    if (!present(root)) continue;
    const listing = await listTranscripts(root, {
      include,
      descend: relative => /^\d{4}(?:\/\d{2}){0,2}$/.test(relative),
      match: name => uuid.exec(name)?.[1],
      async header(file, key) {
        let title = titles.get(key) || '';
        let directory = '';
        for await (const row of rows(file, true)) {
          const p = row.payload;
          if (!isRecord(p)) continue;
          if (row.type === 'session_meta') {
            if (p.id !== key) throw new Error('Session changed');
            directory = string(p.cwd);
            if (p.parent_thread_id || p.thread_source === 'subagent' || (isRecord(p.source) && p.source.subagent)) {
              return { title, directory, subagent: true };
            }
          }
          if (row.type === 'event_msg' && p.type === 'user_message') title ||= string(p.message);
          if (!title && row.type === 'response_item' && p.role === 'user') title = responseMessage(p, 0, '')?.text ?? '';
          if (title && directory) break;
        }
        return { title, directory, archived: folder === 'archived_sessions' };
      },
      read: readCodex,
    });
    result.items.push(...listing.items);
    result.unreadable += listing.unreadable;
  }
  return result;
}

function responseMessage(p: Row, time: number, model: string): Turn | null {
  if (p.type !== 'message' || !Array.isArray(p.content) || (p.role !== 'user' && p.role !== 'assistant')) return null;
  const blocks = p.content.filter(isRecord);
  const kind = p.role === 'user' ? 'input_text' : 'output_text';
  const parts = blocks.filter(block => block.type === kind).map(block => string(block.text));
  const files = blocks.flatMap(block => block.type === 'input_image' ? inlineImageUrl(block.image_url) : []);
  const text = (files.length ? parts.filter(part => !/^<\/?image(?: name=[^>]*)?>$/.test(part.trim())) : parts).join('\n');
  if (p.role === 'assistant') return text ? { role: 'assistant', text, time, model } : null;
  // Rollouts also encode injected context as user messages.
  if (/^\s*(?:# AGENTS\.md instructions|<(?:environment_context|permissions instructions|user_instructions|turn_aborted|skill|subagent_notification|collaboration_mode|instructions|user_shell_command|app-context|system-reminder|local_command_output)\b)/i.test(text)) return null;
  return text || files.length ? { role: 'user', text, time, files } : null;
}

function sameMessage(a: Turn, b: Turn) {
  if (a.role !== b.role || a.text !== b.text) return false;
  if (!a.files?.length || !b.files?.length) return true;
  return a.files.length === b.files.length && a.files.every((file, i) => file.data === b.files?.[i]?.data);
}

async function readCodex(file: string, key: string) {
  const turns: Turn[] = [];
  let previousKind = '';
  let turnId = '';
  let model = '';
  let identified = false;
  for await (const row of rows(file)) {
    const p = row.payload;
    if (!isRecord(p)) continue;
    const time = timestamp(row.timestamp);
    if (row.type === 'session_meta') {
      if (p.id !== key) throw new Error('Session changed');
      identified = true;
    }
    if (row.type === 'turn_context') model = string(p.model);
    const id = string(p.turn_id);
    if (id && id !== turnId) {
      previousKind = '';
      turnId = id;
    }
    let turn: Turn | null = null;
    if (row.type === 'response_item') turn = responseMessage(p, time, model);
    if (row.type === 'event_msg') {
      const text = string(p.message);
      if (p.type === 'user_message') {
        const files = Array.isArray(p.images) ? p.images.flatMap(inlineImageUrl) : [];
        if (text || files.length) turn = { role: 'user', text, time, files };
      }
      if (p.type === 'agent_message' && text) turn = { role: 'assistant', text, time, model };
      if (p.type === 'task_started' || p.type === 'task_complete' || p.type === 'turn_aborted' || p.type === 'thread_rolled_back') previousKind = '';
      if (p.type === 'thread_rolled_back') {
        let count = Number(p.num_turns);
        while (count > 0 && turns.length) if (turns.pop()?.role === 'user') count--;
      }
    }
    if (!turn) continue;
    // Most rollouts pair a model-facing item with a UI event, in either order.
    const last = turns.at(-1);
    if (last && previousKind && previousKind !== row.type && sameMessage(last, turn)) {
      if (!last.files?.length && turn.files?.length) last.files = turn.files;
      previousKind = '';
    } else {
      turns.push(turn);
      previousKind = string(row.type);
    }
  }
  if (!identified) throw new Error('Missing session metadata');
  return turns;
}
