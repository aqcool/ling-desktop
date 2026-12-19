// One trigger-anchored stat dialog seat shared by the Turn-stat pills
// (TurnUsagePanel) and the composer toolbar session stats pills (StatsPills.tsx);
// the matching dialog surface skin lives in stat-dialog.styles.ts.

import { useEffect, useRef, useState, type RefObject } from 'react'
import { useDismissOnOutsidePointer } from '@deepseek-ai/dsh-client-ui-components/client'
import dialogCss from './stat-dialog.styles.ts'

/** Shared Tailwind classes for the portaled stat dialog surface. */
export const STAT_DIALOG_CLASSES = {
  panel: dialogCss.panel,
  title: 'mb-2 flex justify-between gap-4 font-medium text-foreground',
  titleRule: 'mb-2.5 border-t border-t-border',
  titleValue: 'tabular-nums',
  titleLabel: 'inline-flex min-w-0 items-center gap-1.5 [&_svg]:size-[14px] [&_svg]:flex-none',
  details: 'm-0 grid grid-cols-[minmax(76px,auto)_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-muted-foreground [&_dd]:m-0 [&_dd]:min-w-0 [&_dd]:text-right [&_dd]:tabular-nums [&_dd]:text-muted-foreground [&_dt]:m-0 [&_dt]:min-w-0',
  route: '[overflow-wrap:anywhere]',
  reasoning: 'whitespace-nowrap text-muted-foreground',
} as const

/** Open state and refs for one stat dialog. */
export interface StatDialogSeat {
  open: boolean
  setOpen: (open: boolean) => void
  rootRef: RefObject<HTMLSpanElement | null>
  panelRef: RefObject<HTMLDivElement | null>
}

/**
 * One trigger-anchored dialog seat: open state, outside-close.
 * @returns the seat; assign refs to the trigger and the portaled panel.
 */
export function useStatDialog(): StatDialogSeat {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLSpanElement | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)


  // Outside pointerdown closes through the shared primitive; the portaled
  // panel counts as inside. An outside click also closes, because keyboard
  // activation of a sibling trigger fires click without pointerdown; the
  // capture phase lets that click close this dialog before the sibling opens.
  // Escape closes.
  useDismissOnOutsidePointer(rootRef, open, setOpen, panelRef)
  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setOpen(false)
    }
    const onClick = (e: MouseEvent): void => {
      if (e.target instanceof Node
        && rootRef.current?.contains(e.target) !== true
        && panelRef.current?.contains(e.target) !== true) {
        setOpen(false)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('click', onClick, true)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('click', onClick, true)
    }
  }, [open, setOpen])

  return { open, setOpen, rootRef, panelRef }
}
