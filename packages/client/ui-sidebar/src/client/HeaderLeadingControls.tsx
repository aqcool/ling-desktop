/** Window-chrome controls for the fully hidden sidebar (frame shell.leading seat). */
import { useCallback } from 'react'
import { TooltipContent, TooltipTrigger, UiTooltip, UiButton, IconNewChatOutlineRegular, IconPanelLeftOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
// Type-only: pulls the frame's shell.leading slot declaration.
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type { SidebarRootInjected } from './contract/slots.ts'

const ICON_BTN = 'inline-flex size-8 items-center justify-center p-0 duration-150'

/** Full props of the shell.leading occupant. */
export type HeaderLeadingControlsProps =
  PropsRuntime<'shell.leading'>
  & InjectFace<SidebarRootInjected>
  & PropsLocale<'sidebar'>

/**
 * Sidebar-open and New Session controls in the frame's window-chrome seat.
 * The frame mounts this seat for hidden sidebars and owns its placement.
 * Web shows only the sidebar opener; Desktop also retains New Session.
 * @param props - Injected sidebar actions, the global access Hook, and the sidebar locale seat.
 * @returns the sidebar toggle, plus New Session on Desktop while access allows `session/create`.
 */
export function HeaderLeadingControls({
  toggleSidebar, startSession, trackEntryClick, useRemoteAccess, useShortcuts, t,
}: HeaderLeadingControlsProps) {
  // A page whose access snapshot excludes starting a Session keeps only the sidebar toggle here.
  const canStartSession = useRemoteAccess('session/create')
  const desktop = document.documentElement.hasAttribute('data-platform')
  const shortcut = useShortcuts(rows => rows.find(row => row.id === 'sidebar.left.toggle'))
  const newShortcut = useShortcuts(rows => rows.find(row => row.id === 'session.new'))
  const handleOpenClick = useCallback(() => { toggleSidebar() }, [toggleSidebar])
  const labelHandlers = {
    onClick: () => {
      trackEntryClick({ menu_name: 'new_session', position: 'titlebar' })
      startSession()
    },
  } satisfies React.ComponentProps<typeof UiButton>
  return (
    <div className="inline-flex items-center gap-1">
      <UiTooltip delayMs={500}>
        <TooltipTrigger asChild>
          <UiButton variant="ghost" size="icon-sm"
            data-sidebar-opener
            type="button"
            className={ICON_BTN}
            aria-label={t('toggle.open')}
            aria-keyshortcuts={shortcut?.aria}
            onClick={handleOpenClick}
          >
            <IconPanelLeftOutlineRegular size={16} />
          </UiButton>
        </TooltipTrigger>
        <TooltipContent portal={false} shortcutKeys={shortcut?.keys}>{t('toggle.open')}</TooltipContent>
      </UiTooltip>
      {desktop && canStartSession && (
        <UiTooltip delayMs={500}>
          <TooltipTrigger asChild>
            <UiButton variant="ghost" size="icon-sm"
              type="button"
              className={ICON_BTN}
              aria-label={t('session.new.label')}
              aria-keyshortcuts={newShortcut?.aria}
              {...labelHandlers}
            >
              <IconNewChatOutlineRegular size={16} />
            </UiButton>
          </TooltipTrigger>
          <TooltipContent portal={false} shortcutKeys={newShortcut?.keys}>{t('session.new.label')}</TooltipContent>
        </UiTooltip>
      )}
    </div>
  )
}
