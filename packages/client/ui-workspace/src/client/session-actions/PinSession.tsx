/** Session pin hover button over the workspace owner’s shared callbacks. */
import { TooltipContent, TooltipTrigger, UiTooltip, UiButton, IconPinFillRegular, IconPinOutlineRegular } from '@deepseek-ai/dsh-client-ui-components/client'
import clsx from 'clsx'
import type { PinSessionInjected, SessionRowActionProps } from '../contract/slots.ts'
import { ROW_ICON_BUTTON_CLASS, ROW_PINNED_ACTION_CLASS } from '../rows/Rows.tsx'

type PinState = Pick<SessionRowActionProps<PinSessionInjected>, 'sessionId' | 'usePinned' | 'useArchived' | 'useSessionAccess'>

/** The row's pin and archive membership, one Set lookup each, and whether its access allows the toggle. */
function usePinState({ sessionId, usePinned, useArchived, useSessionAccess }: PinState) {
  const pinned = usePinned(set => set.has(sessionId))
  return {
    pinned,
    archived: useArchived(archived => archived.has(sessionId)),
    allowed: useSessionAccess(sessionId, pinned ? 'workspace/unpinSession' : 'workspace/pinSession'),
  }
}

/**
 * Hover button (order 200), also visible without hover when pinned; absent on
 * archived rows and while the Session's access snapshot excludes that toggle.
 * The button is the entry's root element so hoverless rows can show Unpin
 * without revealing other quick actions.
 * @param props - owner share, the access Hook, and the pin share.
 * @returns the button, or null for an archived or refused Session.
 */
export function PinSessionRowButton(props: SessionRowActionProps<PinSessionInjected>) {
  const { sessionId, pinSession, unpinSession, t } = props
  const { pinned, archived, allowed } = usePinState(props)
  if (archived || !allowed) return null
  const buttonHandlers = { onClick: () => { (pinned ? unpinSession : pinSession)(sessionId) } }
  return (
    <UiTooltip delayMs={500}>
      <TooltipTrigger asChild>
        <UiButton variant="ghost" size="icon-sm"
          type="button"
          className={clsx(ROW_ICON_BUTTON_CLASS, pinned && ROW_PINNED_ACTION_CLASS)}
          aria-label={t(pinned ? 'menu.unpinSession' : 'menu.pinSession')}
          {...buttonHandlers}
        >
          {pinned ? <IconPinFillRegular size={14} /> : <IconPinOutlineRegular size={14} />}
        </UiButton>
      </TooltipTrigger>
      <TooltipContent side="bottom" portal align="end">{t(pinned ? 'actions.unpin' : 'actions.pin')}</TooltipContent>
    </UiTooltip>
  )
}
