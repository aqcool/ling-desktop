import type { ProjectEntry } from '@/lib/api/types';
import { formatDirectoryName } from '@/lib/utils';
import type { ImportSession } from './useSessionImport';

export function groupByProject(sessions: ImportSession[], projects: ProjectEntry[]) {
  const registered = new Map(projects.map(project => [project.path, project]));
  type Group = {
    key: string;
    path: string | null;
    name: string;
    projectId?: string;
    items: ImportSession[];
  };
  const groups = new Map<string, Group>();
  for (const item of sessions) {
    const path = item.projectPath;
    const key = path ?? `missing:${item.directory}`;
    let group = groups.get(key);
    if (!group) {
      const project = path ? registered.get(path) : undefined;
      const folder = path || item.directory;
      const name = project?.label || (folder && formatDirectoryName(folder));
      group = { key, path, name, projectId: project?.id, items: [] };
      groups.set(key, group);
    }
    group.items.push(item);
  }
  return [...groups.values()];
}
