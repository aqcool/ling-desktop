/** Anchored, outside-dismissed popover shell the timing pickers share. */
import { useRef } from 'react'
import type { ReactNode, RefObject } from 'react'
import clsx from 'clsx'
import { Popover, PopoverAnchor, PopoverContent, preservePanelFocus, useDismissOnOutsidePointer } from '@deepseek-ai/dsh-client-ui-components/client'

/** Inputs of the picker shell. */
export interface PickerPopoverProps {
  /** Whether the panel is mounted. */
  readonly open: boolean
  /** The row's trigger button, which anchors the panel and counts as inside for dismissal. */
  readonly anchorRef: RefObject<HTMLElement | null>
  /** Accessible name of the panel. */
  readonly label: string
  /** Layout of this picker's contents. */
  readonly className: string
  /** Dismiss the panel. */
  readonly onClose: () => void
  /** The picker's columns or month grid. */
  readonly children: ReactNode
}

/**
 * Render one picker panel into `document.body`, fixed below its trigger.
 *
 * The panel is a portal, so an ancestor's `overflow` cannot crop it, and a
 * pointerdown outside both the trigger and the panel dismisses it.
 * @param props - open state, the trigger, the panel name and layout class, the dismissal callback, and the contents.
 * @returns the panel while open, and nothing while closed.
 */
export function PickerPopover({ open, anchorRef, label, className, onClose, children }: PickerPopoverProps): ReactNode {
  const panelRef = useRef<HTMLDivElement>(null)
  useDismissOnOutsidePointer(anchorRef, open, onClose, panelRef)
  if (!open) return null
  const popoverContentHandlers = {
    onClick: (event) => { event.stopPropagation() },
  } satisfies React.ComponentProps<typeof PopoverContent>
  return <Popover open>
    <PopoverAnchor virtualRef={anchorRef} />
    <PopoverContent side="bottom" align="start" sideOffset={6} collisionPadding={12}
      onOpenAutoFocus={preservePanelFocus} onCloseAutoFocus={preservePanelFocus} ref={panelRef}
      className={clsx('z-[1100] w-auto max-w-[calc(100vw-24px)] max-h-(--radix-popover-content-available-height) overflow-x-hidden overflow-y-auto', className)}
      // The rows that open a picker declare `aria-haspopup="dialog"`, so the
      // panel is the dialog they announce, named by the row's own label.
      role="dialog"
      aria-label={label}
      // A click inside the panel belongs to the picker, not to the row that
      // opened it: React bubbles portal events through the React tree.
      {...popoverContentHandlers}
    >
      {children}
    </PopoverContent>
  </Popover>
}
