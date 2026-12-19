/**
 * The `files` page: a file browser with no file chosen yet.
 *
 * Its header spans the page: the workspace root's path, the tree's reload,
 * the search-bar toggle, and the directory actions. The pane's navigator fills the page below it and
 * stays shown, so the page draws no navigator toggle; picking a file leaves this page as
 * it is and opens the file where the right Sidebar places it by default
 * (`FileNavigator`).
 */
import { selectSessionDirectory } from '@deepseek-ai/dsh-api-session-controller/client/directories'
import { resolveWorkspacePath } from '@deepseek-ai/dsh-util-workspace-path'
import { useCallback, useEffect } from 'react'
import type { ReactNode } from 'react'
import type {} from '@deepseek-ai/dsh-client-ui-context-menu/client'
import type {
  InjectFace, PropsLocale, PropsRenderFactories, PropsRenderSlots, PropsRuntime, PropsStore,
} from '@deepseek-ai/dsh-client-ui-slots/client'
import {
  TooltipContent, TooltipTrigger, UiTooltip, UiButton, IconPauseOutlineRegular, IconPlayOutlineRegular, IconRefreshOutlineRegular,
  IconSearchOutlineRegular, PathLabel,
} from '@deepseek-ai/dsh-client-ui-components/client'
import type { FilesInjected } from './face.ts'
import type {} from './FileNavigator.tsx'
import type {} from './locales.ts'
import type { createFilesStore } from './store.ts'

const TOOL_BTN = 'inline-flex size-7 shrink-0 items-center justify-center p-0 disabled:cursor-not-allowed disabled:opacity-40'

/** The page's composed props: the tab it draws, its directory-actions seat, the pane records and the tree's face, and copy. */
export type FilesBodyProps =
  & PropsRuntime<'sidebar.right.pane.tab'>
  & PropsRenderSlots<'sidebar.right.tab.files.actions'>
  & PropsRenderFactories
  & PropsStore<ReturnType<typeof createFilesStore>>
  & InjectFace<FilesInjected>
  & PropsLocale<'sidebarFiles'>

/**
 * The `files` page body.
 * @param props - composed slot props.
 * @returns the header above the pane's navigator, or the workspace line.
 */
export function FilesBody(props: FilesBodyProps): ReactNode {
  const {
    useTabInfo, sessionId, useSessions, useStore, actions, refresh, focus, placeBeside, reveal,
    setAutoRefresh, renderSlot, renderFactorySlot, t, useContextMenu,
  } = props
  const { tab, panel } = useTabInfo()
  const { getTriggerProps } = useContextMenu()
  const onOpen = useCallback((address: string): void => {
    if (panel.isFloating) tab.actions.openResource(address)
    else tab.actions.openResource(address, { paneId: panel.id })
  }, [tab.actions, panel.id, panel.isFloating])
  useEffect(
    () => tab.actions.bindCommands({ refresh: () => { refresh(panel.id) } }),
    [tab.actions, panel.id, refresh],
  )
  const cwd = useSessions(sessions => selectSessionDirectory(sessions, sessionId))
  // A directory link opens this page at that directory: the pane's tree expands
  // to it, marks its row, and scrolls it into view once, as a file tab's own
  // file is revealed once; another directory named later is revealed in turn.
  const target = tab.navigation.params?.path
  useEffect(() => {
    reveal(panel.id, target === undefined ? undefined : resolveWorkspacePath(cwd, target))
  }, [reveal, panel.id, cwd, target])
  // The setting belongs to a listed tree, so there is nothing to set before one.
  const autoRefresh = useStore((store) => {
    const tree = store.byPane[panel.id]?.tree
    return tree?.root === cwd ? tree?.autoRefresh : undefined
  })
  const searchBarOpen = useStore(store => store.byPane[panel.id]?.searchBarOpen) === true
  useEffect(() => cwd === undefined ? undefined : placeBeside(tab.id), [cwd, placeBeside, tab.id])

  if (cwd === undefined) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center" data-files-state="no-workspace">
        <p className="m-0 text-sm text-muted-foreground">{t('noWorkspace')}</p>
      </div>
    )
  }
  const automatic = autoRefresh ?? true
  const navigator = renderFactorySlot('sidebar.files.navigator', { useTabInfo, page: true, onOpen })
  const autoRefreshHandlers = { onClick: () => { setAutoRefresh(panel.id, !automatic) } }
  const reloadHandlers = { onClick: () => { refresh(panel.id) } }
  const placeholderHandlers = {
    onClick: (event) => {
      if (searchBarOpen) {
        event.currentTarget.focus()
        actions.searchBarShown(panel.id, false)
      } else focus(panel.id)
    },
  } satisfies React.ComponentProps<typeof UiButton>
  return (
    <div className="flex h-full min-h-0 flex-col" data-files-page>
      <div className="flex h-9 shrink-0 items-center gap-1 border-b border-border pl-4 pr-2.5">
        <PathLabel path={cwd} className="min-w-0 flex-1 truncate text-sm font-normal text-foreground" data-files-path
          {...getTriggerProps({ kind: 'directory', value: { sessionId, path: cwd } })} />
        <span hidden>
          <UiButton variant="ghost" size="icon-sm" type="button" className={TOOL_BTN} aria-label={t('autoRefresh')}
            aria-pressed={automatic} disabled={autoRefresh === undefined} data-files-auto-refresh
            title={t(automatic ? 'autoRefresh.disable' : 'autoRefresh.enable')}
            {...autoRefreshHandlers}>
            {automatic ? <IconPauseOutlineRegular /> : <IconPlayOutlineRegular />}
          </UiButton>
        </span>
        <UiTooltip delayMs={500}>
          <TooltipTrigger asChild>
            <UiButton variant="ghost" size="icon-sm"
              type="button"
              className={TOOL_BTN}
              aria-label={t('reload')}
              aria-keyshortcuts={tab.refreshShortcut?.aria}
              data-files-reload
              {...reloadHandlers}
            >
              <IconRefreshOutlineRegular />
            </UiButton>
          </TooltipTrigger>
          <TooltipContent side="bottom" portal={false} shortcutKeys={tab.refreshShortcut?.keys}>{t('reload')}</TooltipContent>
        </UiTooltip>
        <UiTooltip delayMs={500}>
          <TooltipTrigger asChild>
            <UiButton variant="ghost" size="icon-sm"
              type="button"
              className={TOOL_BTN}
              aria-label={t('search.placeholder')}
              aria-expanded={searchBarOpen}
              data-files-search-toggle
              {...placeholderHandlers}
            >
              <IconSearchOutlineRegular />
            </UiButton>
          </TooltipTrigger>
          <TooltipContent side="bottom" portal={false}>{t('search.placeholder')}</TooltipContent>
        </UiTooltip>
        <div className="flex shrink-0 items-center gap-1">
          {renderSlot('sidebar.right.tab.files.actions', { absolutePath: cwd })}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-hidden" data-files-content>{navigator}</div>
    </div>
  )
}
