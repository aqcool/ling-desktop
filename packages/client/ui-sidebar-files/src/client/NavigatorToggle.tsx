/**
 * The navigator's show/hide control, at the end of a document preview's
 * header through its Factory; the `files` page's tree is always
 * shown and has none. It writes the pane's choice, which every file tab of
 * the pane reads, and registers itself with the face, which hands it the
 * keyboard when Escape closes the navigator.
 */
import { selectSessionDirectory } from '@deepseek-ai/dsh-api-session-controller/client/directories'
import { useCallback } from 'react'
import type { ReactNode } from 'react'
import type { FactoryComponentPropsOf } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { UseSidebarRightTabInfo } from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import { TooltipContent, TooltipTrigger, UiTooltip, UiButton, IconFolderCloseRegular, IconFolderOpenRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { FilesInjected } from './face.ts'
import type { createFilesStore } from './store.ts'
import type {} from './locales.ts'

/** The tab whose pane's navigator this control toggles. */
export interface NavigatorToggleInput {
  readonly useTabInfo: UseSidebarRightTabInfo
}

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface SlotFactoryMap {
    /** Show or hide the pane's workspace tree; absent without a working directory. */
    'sidebar.files.navigator.toggle': {
      scope: 'session'
      props: NavigatorToggleInput
      store: ReturnType<typeof createFilesStore>
      locale: 'sidebarFiles'
      inject: Pick<FilesInjected, 'toggleDrawn'>
    }
  }
}

/**
 * Show or hide the pane's navigator.
 * @param props - the tab, the pane records, the face's registration, and copy.
 * @returns the toggle, or nothing without a workspace.
 */
export function NavigatorToggle(
  { useTabInfo, sessionId, useSessions, useStore, actions, toggleDrawn, t }: FactoryComponentPropsOf<'sidebar.files.navigator.toggle'>,
): ReactNode {
  const { panel } = useTabInfo()
  const cwd = useSessions(sessions => selectSessionDirectory(sessions, sessionId))
  const open = useStore(store => store.byPane[panel.id]?.open) === true
  // Stable, so the control registers once per drawing rather than on every render.
  const toggleRef = useCallback((button: HTMLElement | null) => { toggleDrawn(panel.id, button) }, [toggleDrawn, panel.id])
  if (cwd === undefined) return null
  const label = t(open ? 'navigator.hide' : 'navigator.show')
  const buttonHandlers = { onClick: () => { actions.shown(panel.id, !open) } }
  return (
    <UiTooltip delayMs={500}>
      <TooltipTrigger asChild>
        <UiButton variant={open ? 'secondary' : 'ghost'} size="icon-sm"
          ref={toggleRef}
          type="button"
          className="size-7 shrink-0 p-0"
          aria-label={label}
          aria-expanded={open}
          data-files-navigator-toggle
          {...buttonHandlers}
        >
          {open ? <IconFolderOpenRegular /> : <IconFolderCloseRegular />}
        </UiButton>
      </TooltipTrigger>
      <TooltipContent side="bottom" portal={false}>{label}</TooltipContent>
    </UiTooltip>
  )
}
