import type { ChatPart, ChatLine } from './native-host';
import {
  normalizeToolName,
  toolDescription,
  toolFileDiffs,
  toolInputPath,
  executeToolCalls,
  subagentSessionId,
  todoWriteItems,
} from './tools';
function toolFilePath(directory: string, file: string) {
  const windows = /^(?:[a-z]:[\\/]|\\\\)/i.test(directory);
  const root = directory.replaceAll('\\', '/').replace(/\/$/, '') + '/';
  const normalized = windows ? file.replaceAll('\\', '/') : file;
  const local = normalized.startsWith(root) ? normalized.slice(root.length) : normalized.replace(/^\.\//, '');
  if (/[\0:\\]/.test(local) || local.split('/').some((p) => !p || p === '.' || p === '..')) return;
  return local;
}

type Tool = Extract<ChatPart, { type: 'tool' }>;

export function toolDetails(part: Tool, directory: string) {
  const { state } = part;
  const name = normalizeToolName(part.name);
  if (name === 'ling_secret') return;
  const input = typeof state.input === 'object' ? state.input : undefined;
  const description = toolDescription(name, input, state.metadata);
  const patch = name === 'patch' || name === 'apply_patch';
  const changes = patch || name === 'edit' || name === 'write' ? toolFileDiffs(state.metadata) : [];
  const changed = new Map(changes.map((change) => [change.file, change]));
  const files = new Set(changed.keys());
  if (patch && description?.kind === 'files') for (const file of description.files) files.add(file);
  if (patch && description?.kind === 'path') files.add(description.value);
  if (['read', 'write', 'edit', 'multiedit'].includes(name)) {
    const path = toolInputPath(input);
    if (path) files.add(path);
  }
  const command =
    (name === 'shell' || name === 'bash') && typeof input?.command === 'string' ? input.command : undefined;
  const calls = name === 'execute' ? executeToolCalls(state.metadata) : [];
  const tasks = name === 'todowrite' ? todoWriteItems(input) : null;
  const child = name === 'subagent' ? subagentSessionId(state.metadata) : undefined;
  const detail =
    description?.kind === 'text' || description?.kind === 'path'
      ? description.value
      : description?.kind === 'tools'
      ? description.calls.map((c) => c.name + (c.count > 1 ? ' × ' + c.count : '')).join(' · ')
      : description?.kind === 'files'
      ? description.files.join(' · ')
      : command;
  return {
    patch,
    command,
    detail,
    tasks,
    child,
    calls,
    files: [...files].map((file) => ({ file, path: toolFilePath(directory, file), change: changed.get(file) })),
  };
}

export function activeTools(lines: ChatLine[]) {
  const names: string[] = [];
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (line.kind === 'user') break;
    for (const p of line.parts ?? []) {
      if (p.type !== 'tool' || (p.state.status !== 'running' && p.state.status !== 'streaming')) continue;
      const children =
        normalizeToolName(p.name) === 'execute'
          ? executeToolCalls(p.state.metadata)
              .filter((c) => c.status === 'running')
              .map((c) => c.tool)
          : [];
      names.push(...(children.length ? children : [p.name]));
    }
  }
  return names;
}
