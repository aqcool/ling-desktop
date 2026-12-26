import { expect, test } from 'bun:test';
import type { SessionSidebarRow } from '../sessionSidebarRowModel';
import type { SessionNode } from '../types';
import { sessionRevealTarget } from './sessionRevealTarget';

const node = (id: string, children: SessionNode[] = []): SessionNode => ({
  session: {
    id, title: id, projectID: 'repo', directory: '/repo', time: { created: 1, updated: 1 }, cost: 0,
    tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
  },
  children, worktree: null,
});

const row = (item: SessionNode, context: 'mixed-compact' | 'project'): SessionSidebarRow => ({
  kind: 'session', key: context + item.session.id, node: item, estimateSize: 30, depth: 1,
  ownsWork: false, projectId: 'repo', ownerProjectId: 'repo', groupDirectory: '/repo', ownerKey: null,
  selectionScopeKey: null, archived: false, renderContext: context, secondaryMeta: {}, expanded: false,
});

test('reveals the project branch ahead of the same conversation in Work', () => {
  const target = node('open');
  const parent = node('agent', [target]);
  const work = row(target, 'mixed-compact');
  const project: SessionSidebarRow = {
    kind: 'project-header', key: 'project:repo:header', collapsed: true, estimateSize: 28, collapsedNodes: [parent],
    section: { project: { id: 'repo', normalizedPath: '/repo' }, groups: [] },
  };
  const more: SessionSidebarRow = {
    kind: 'show-control', key: 'repo:more', estimateSize: 28, more: true, fewer: false,
    hiddenNodes: [parent], containerKey: 'repo', currentCount: 10, increment: 10, requestedCount: 10,
  };
  const ancestor = row(parent, 'project');
  const direct = row(target, 'project');
  for (const next of [project, more, ancestor, direct]) {
    expect(sessionRevealTarget([work, next], 'open')).toBe(next);
  }
  expect(sessionRevealTarget([work], 'open')).toBe(work);
  expect(sessionRevealTarget([work, project], 'absent')).toBeUndefined();
});
