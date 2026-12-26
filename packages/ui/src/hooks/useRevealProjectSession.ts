import React from 'react';
import { useSessionFoldersStore } from '@/stores/useSessionFoldersStore';
import { sessionExpansionKey } from '@/components/session/sidebar/sessionSidebarRowModel';
import { applyShowControl, toggleActivityZone, toggleProjectsCaption } from '@/components/session/sidebar/projects/sessionProjectListActions';
import type { SessionProjectListProps } from '@/components/session/sidebar/projects/SessionProjectScroller';
import { useSessionReveal } from '@/components/session/sidebar/projects/sessionReveal';
import { containsSession, sessionRevealTarget } from '@/components/session/sidebar/projects/sessionRevealTarget';

export function useResetSearchOnReveal(reset: () => void) {
  React.useEffect(() => useSessionReveal.subscribe(({ request }) => {
    if (request?.isCurrentRuntime()) reset();
  }), [reset]);
}

export function useRevealProjectSession(
  { model, actions, view }: SessionProjectListProps, scrollElement: HTMLElement | null,
) {
  const request = useSessionReveal((state) => state.request);
  const ready = request && !view.mobileVariant && !view.hasSessionSearchQuery && scrollElement;
  const id = ready && request.isCurrentRuntime() ? request.sessionId : null;
  const row = id ? sessionRevealTarget(model.rowModel.rows, id) : undefined;
  const index = row && model.rowModel.rowIndexByKey.get(row.key);
  const last = React.useRef<{ request: typeof request; step: string } | null>(null);

  React.useEffect(() => {
    if (!ready || !request || useSessionReveal.getState().request !== request) return;
    const finish = () => useSessionReveal.setState({ request: null });
    if (!id) return finish();
    const project = model.singleProjectMode && model.projectSections.find((section) =>
      section.groups.some((group) => containsSession(group.sessions, id)));
    const switchTo = project && !model.sectionsForRender.some((section) => section.project.id === project.project.id) ? project.project.id : null;
    const step = switchTo ?? (row?.kind === 'show-control' ? `${row.key}:${row.currentCount}` : row?.key);
    if (!step) return finish();
    if (last.current?.request === request && last.current.step === step) return;
    last.current = { request, step };
    if (switchTo) return actions.setSingleProjectId(switchTo);
    if (!row) return finish();
    switch (row.kind) {
      case 'caption': return toggleProjectsCaption(row, { model });
      case 'activity-header': return toggleActivityZone(row, { model, actions });
      case 'project-header': return actions.toggleProject(row.section.project.id);
      case 'group-header': return actions.group.onToggleCollapsedGroup(row.groupKey);
      case 'folder-header': return useSessionFoldersStore.getState().toggleFolderCollapse(row.folder.id);
      case 'show-control': {
        const count = row.hiddenNodes.findIndex((node) => node.session.id === id || containsSession(node.children, id)) + 1;
        return applyShowControl({ ...row, increment: Math.max(row.increment, count) }, 'more', { model, actions });
      }
      case 'run': return model.groupProps.toggleParent(row.expansionKey);
      case 'session':
        if (row.node.session.id !== id && row.expanded === false) {
          return model.groupProps.toggleParent(sessionExpansionKey(row.renderContext, row.archived, row.node.session.id));
        }
        return finish();
      default: return finish();
    }
  }, [actions, id, model, ready, request, row]);

  return row?.kind === 'session' && index !== undefined && (row.node.session.id === id || row.expanded !== false)
    ? { index, id: index } : null;
}
