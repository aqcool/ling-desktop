import type { SessionSidebarRow } from '../sessionSidebarRowModel';
import type { SessionNode } from '../types';

export function containsSession(nodes: readonly SessionNode[] | undefined, id: string): boolean {
  return Boolean(nodes?.some((node) => node.session.id === id || containsSession(node.children, id)));
}

function holdsSession(row: SessionSidebarRow, id: string): boolean {
  switch (row.kind) {
    case 'activity-header':
    case 'caption':
    case 'project-header': return row.collapsed && containsSession(row.collapsedNodes, id);
    case 'group-header': return row.collapsed && row.allSessions.some((session) => session.id === id);
    case 'folder-header': return row.collapsed && row.deleteSessions.some((session) => session.id === id);
    case 'show-control': return row.more && containsSession(row.hiddenNodes, id);
    case 'session': return containsSession(row.node.children, id);
    case 'run': return !row.expanded && containsSession(row.laneNodes, id);
    default: return false;
  }
}

function isProjectRow(row: SessionSidebarRow): boolean {
  switch (row.kind) {
    case 'activity-header': return false;
    case 'group-header':
    case 'folder-header': return !row.mixed;
    case 'show-control': return !row.containerKey.startsWith('activity:');
    case 'run':
    case 'session': return row.renderContext === 'project';
    default: return true;
  }
}

export function sessionRevealTarget(rows: readonly SessionSidebarRow[], id: string) {
  const match = (row: SessionSidebarRow) => row.kind === 'session' && row.node.session.id === id;
  const direct = rows.find((row) => isProjectRow(row) && match(row));
  if (direct) return direct;
  const parents = rows.filter((row) => holdsSession(row, id));
  return parents.find((row) => isProjectRow(row) && row.kind !== 'session')
    ?? [...parents].reverse().find((row) => isProjectRow(row) && row.kind === 'session')
    ?? rows.find(match)
    ?? parents.find((row) => row.kind !== 'session')
    ?? parents[parents.length - 1];
}
