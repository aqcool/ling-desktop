import { z } from 'zod';
import { getRuntimeKey } from '@/lib/runtime-switch';
import { normalizePath } from '@/lib/pathNormalization';
import { getSafeStorage } from '@/stores/utils/safeStorage';
import { resolveProjectDirectory } from '@/stores/config/worktreeProjects';

const fields = z.object({
  language: z.string().max(80),
  manager: z.string().max(80),
  dev: z.string().max(500),
  instructions: z.string().max(4000),
});

export type ProjectAI = z.infer<typeof fields>;
export const projectAIKey = (runtime: string, path: string) =>
  'ling.projectAI.v1.' + JSON.stringify([runtime, normalizePath(path)]);

export function loadProjectAI(key: string): ProjectAI {
  const raw = getSafeStorage().getItem(key);
  if (raw) {
    try {
      const parsed = fields.safeParse(JSON.parse(raw));
      if (parsed.success) return parsed.data;
    } catch {
      return { language: '', manager: '', dev: '', instructions: '' };
    }
  }
  return { language: '', manager: '', dev: '', instructions: '' };
}

export function saveProjectAI(key: string, value: ProjectAI) {
  if (Object.values(value).some(entry => entry.trim())) getSafeStorage().setItem(key, JSON.stringify(fields.parse(value)));
  else getSafeStorage().removeItem(key);
}

export function projectAINote(directory: string | null | undefined, runtime = getRuntimeKey()) {
  if (!directory || runtime !== getRuntimeKey()) return [];
  const project = resolveProjectDirectory(directory);
  if (!project) return [];
  const value = loadProjectAI(projectAIKey(runtime, project));
  const lines = [
    value.language.trim() && 'Preferred reply language: ' + value.language.trim(),
    value.manager.trim() && 'Preferred package manager: ' + value.manager.trim(),
    value.dev.trim() && 'Development command (reference only): ' + value.dev.trim(),
    value.instructions.trim(),
  ].filter(Boolean);
  return lines.length ? [{ text: ['Project preferences from the user for this conversation', ...lines].join('\n'), synthetic: true }] : [];
}
