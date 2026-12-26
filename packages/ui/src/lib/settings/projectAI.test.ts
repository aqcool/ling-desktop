import { afterEach, expect, test } from 'bun:test';
import { getRuntimeKey } from '@/lib/runtime-switch';
import { useProjectsStore } from '@/stores/useProjectsStore';
import { getSafeStorage } from '@/stores/utils/safeStorage';
import { loadProjectAI, projectAIKey, projectAINote, saveProjectAI } from './projectAI';

const project = '/workspace/alpha';
const runtime = getRuntimeKey();
const key = projectAIKey(runtime, project);
const original = useProjectsStore.getState().projects;
const values = { language: ' Chinese ', manager: 'bun', dev: 'bun run dev', instructions: 'Keep tests focused.' };

afterEach(() => {
  getSafeStorage().removeItem(key);
  useProjectsStore.setState({ projects: original });
});

test('project notes follow the current project and runtime only', () => {
  useProjectsStore.setState({ projects: [{ id: 'alpha', path: project }, { id: 'beta', path: '/workspace/beta' }] });
  saveProjectAI(key, values);
  expect(loadProjectAI(projectAIKey(runtime, project + '/'))).toEqual(values);
  expect(projectAINote('/workspace/beta')).toEqual([]);
  expect(projectAINote(project, 'other-runtime')).toEqual([]);
  expect(projectAINote(null)).toEqual([]);
  const [note] = projectAINote(project);
  expect(note?.text).toContain('Preferred reply language: Chinese');
  expect(note?.text).toContain('Preferred package manager: bun');
  expect(note?.text).toContain('Development command (reference only): bun run dev');
  expect(note?.text).toContain(values.instructions);
});

test('clearing settings removes the note and malformed values do not leak into messages', () => {
  useProjectsStore.setState({ projects: [{ id: 'alpha', path: project }] });
  saveProjectAI(key, values);
  saveProjectAI(key, { language: ' ', dev: '', manager: '', instructions: '' });
  expect(getSafeStorage().getItem(key)).toBeNull();
  expect(projectAINote(project)).toEqual([]);
  getSafeStorage().setItem(key, '{broken');
  expect(projectAINote(project)).toEqual([]);
});
