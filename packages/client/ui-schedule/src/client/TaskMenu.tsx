/**
 * Anchored dropdown menu of the task manager's rule rows and task header.
 *
 * This is the schedule-local copy of the shared `Menu` implementation. The
 * pinned `header` slot and the `data-menu-field` keyboard handover exist for
 * the Time zone row's search box, so the four call sites here keep that
 * capability locally instead of extending the shared card.
 */
import { useCallback, useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import clsx from 'clsx'
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuGroup, DropdownMenuLabel,
  DropdownMenuItem, DropdownMenuSeparator, preservePanelFocus,
  IconCheckOutlineRegular, isMobileDevice, useDismissOnOutsidePointer,
} from '@deepseek-ai/dsh-client-ui-components/client'

/** Selectable row of a {@link TaskMenu}. */
export interface TaskMenuItem {
  /** Identifier `onSelect` receives when the row is activated. */
  id: string
  /** Visible row label. */
  label: ReactNode
  /** Whether the row cannot be activated, and is not a step of the arrow walk. */
  disabled?: boolean
  /** Leading icon. */
  icon?: ReactNode
  /** Destructive row: error-colored text and icon, and the danger hover fill. */
  danger?: boolean
}

/** Hairline between item groups (not selectable). */
export interface TaskMenuSeparator {
  type: 'separator'
  id: string
}

/** Non-interactive heading row above a group of items. */
export interface TaskMenuLabel {
  type: 'label'
  id: string
  text: string
}

/** One TaskMenu entry: a row, a separator, or a heading label. */
export type TaskMenuEntry = TaskMenuItem | TaskMenuSeparator | TaskMenuLabel

/** Inputs of {@link TaskMenu}. */
export interface TaskMenuProps {
  /** Whether the list is showing (owner-controlled). */
  open: boolean
  /** The trigger element, rendered in place. */
  anchor: ReactNode
  /** Selectable rows and optional separators or heading labels (default none). */
  items?: readonly TaskMenuEntry[]
  /** Row shown as selected, marked with a trailing check. */
  selectedId?: string | undefined
  /** Row activation callback (not called for disabled rows). */
  onSelect: (id: string) => void
  /** Invoked on an outside pointer press, Escape, or a window blur that moved focus into an iframe. */
  onClose: () => void
  /** List alignment against the anchor (default 'start'). */
  align?: 'start' | 'end'
  /** Render the list into document.body, fixed-positioned by its CSS anchor. */
  portal?: boolean
  /** Owner content pinned above the scrolling rows. */
  header?: ReactNode
  /** Extra class on the anchor wrapper span. */
  className?: string | undefined
  /** Extra class on the dropdown card itself; the only style hook that reaches a portaled list. */
  listClassName?: string | undefined
}

/**
 * Whether an entry is a group hairline.
 * @param entry - one menu entry.
 * @returns true for a separator entry.
 */
function isSeparator(entry: TaskMenuEntry): entry is TaskMenuSeparator {
  return 'type' in entry && entry.type === 'separator'
}

/**
 * Whether an entry is a non-interactive heading.
 * @param entry - one menu entry.
 * @returns true for a heading entry.
 */
function isLabel(entry: TaskMenuEntry): entry is TaskMenuLabel {
  return 'type' in entry && entry.type === 'label'
}

/**
 * Render an anchored dropdown menu. While the list is open, Tab settles the
 * focused row — from the trigger, Tab enters the list instead — Escape and
 * Shift+Tab close it and return focus to the anchor's first enabled button, and
 * selecting a row does the same.
 * @param props.open - whether the list is showing (owner-controlled).
 * @param props.anchor - the trigger element, rendered in place.
 * @param props.items - selectable rows and optional separators or heading labels.
 * @param props.selectedId - row shown as selected.
 * @param props.onSelect - row activation callback, not called for disabled rows.
 * @param props.onClose - invoked on an outside pointer press, Escape, or a
 * window blur that moved focus into a cross-origin iframe.
 * @param props.align - list alignment against the anchor (default 'start').
 * @param props.portal - render the list into document.body, fixed-positioned
 * by its CSS anchor (follows scroll and resize while open).
 * @param props.header - owner content pinned above the scrolling rows; a control
 * it marks `data-menu-field` takes the keyboard on desktop when opened. Phones and tablets
 * require explicit field focus.
 * @param props.className - extra class on the anchor wrapper span.
 * @param props.listClassName - extra class on the dropdown card itself.
 * @returns the anchor wrapper with the conditional list.
 */
export function TaskMenu({ open, anchor, items = [], selectedId, onSelect, onClose, align = 'start', portal = false, header, className, listClassName }: TaskMenuProps) {
  const rootRef = useRef<HTMLSpanElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  /** Index the arrow walk last focused, the resume point when focus left the rows. */
  const walkIndex = useRef<number | null>(null)
  /** Whether this open already moved the keyboard into the list. */
  const handedOver = useRef(false)
  const openRef = useRef(open)
  openRef.current = open
  /** Latest close callback, so the document listeners bind once per open. */
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  const dismiss = useCallback(() => { closeRef.current() }, [])

  useDismissOnOutsidePointer(rootRef, open, dismiss, listRef)

  /* jscpd:ignore-start -- schedule-local copy of the shared ui-components Menu; the two owners change independently. */
  /**
   * Hand the keyboard back to the anchor's first enabled button. Focus left on
   * a removed row otherwise falls to the page body, where the next Tab restarts
   * from the top of the page.
   */
  const refocusAnchor = (): void => {
    rootRef.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()
  }

  /**
   * Post-selection focus, for the paths where the rows unmount with the list.
   * A selection whose owner keeps the menu open is left alone, and so is an
   * owner that moved focus itself: only a keyboard left on the closing list
   * (or on the body its removal produced) comes back to the anchor.
   */
  const refocusAfterSelection = (): void => {
    queueMicrotask(() => {
      if (openRef.current) return
      const active = document.activeElement
      if (active === null || active === document.body || listRef.current?.contains(active) === true) refocusAnchor()
    })
  }
  /* jscpd:ignore-end */

  // Header fields take focus once per open; mobile fields require an explicit tap.
  useEffect(() => {
    if (!open) {
      handedOver.current = false
      return
    }
    if (handedOver.current || isMobileDevice()) return
    const list = listRef.current
    /* v8 ignore next -- the list is rendered in the same commit that sets `open`, before this effect runs. */
    if (list === null) return
    const field = list.querySelector<HTMLElement>('[data-menu-field]')
    if (field === null) return
    handedOver.current = true
    field.focus()
  }, [open])

  useEffect(() => {
    if (!open) {
      walkIndex.current = null
      return
    }
    /* jscpd:ignore-start -- schedule-local copy of the shared ui-components Menu; the two owners change independently. */
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.defaultPrevented) return
      // Where the keyboard is, computed once: the menu owns it when it holds a
      // row or sits on its anchor region.
      const focused = document.activeElement
      const insideList = listRef.current?.contains(focused) === true
      const anchored = rootRef.current?.contains(focused) === true || insideList
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        // Closing hands the keyboard back when the menu had it.
        dismiss()
        if (anchored) refocusAnchor()
      }
      // Tab settles like Enter and Shift+Tab leaves like Escape, so a menu's
      // keys mean what they mean in the composer. Only a keyboard already on
      // the trigger or inside the list is intercepted: Tab elsewhere on the
      // page keeps the browser's traversal even while a menu is open.
      if (e.key === 'Tab') {
        const list = listRef.current
        /* v8 ignore next -- the list is mounted whenever this effect's `open` is true. */
        if (list === null) return
        if (!anchored) return
        if (e.shiftKey) {
          e.preventDefault()
          dismiss()
          refocusAnchor()
          return
        }
        // Tab settles the row it is on; from the anchor it enters the list. A
        // focused control that is not a row (the header search box) and a list
        // with no enabled row keep the browser's traversal instead.
        if (insideList) {
          if (focused instanceof Element && focused.getAttribute('role') === 'menuitem') {
            e.preventDefault()
            ;(focused as HTMLElement).click()
          }
          return
        }
        const row = list.querySelector<HTMLElement>('[role="menuitem"]:not([data-disabled])')
        if (row === null) return
        e.preventDefault()
        row.focus()
        walkIndex.current = 0
        return
      }
      // Arrows walk the list. A keyboard still on the anchor enters at the end
      // the step comes from — unless it already walked, in which case the walk
      // resumes where it last put focus. The walk resumes from that recorded
      // index, not from `document.activeElement`: a row that refused focus (a
      // hidden portal frame, a detached node) would otherwise re-enter at the
      // near end on every press and the walk would alternate between two rows.
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
      // An embedded search field owns its text-navigation keys. Arrow keys may
      // still enter the result list, while Home and End keep moving its caret.
      if (e.target instanceof HTMLInputElement && (e.key === 'Home' || e.key === 'End')) return
      const list = listRef.current
      /* v8 ignore next -- the list is mounted whenever this effect's `open` is true. */
      if (list === null) return
      if (!anchored) return
      const buttons = Array.from(list.querySelectorAll<HTMLElement>('[role="menuitem"]:not([data-disabled])'))
      if (buttons.length === 0) return
      const index = buttons.indexOf(focused as HTMLElement)
      const from = index >= 0 ? index : walkIndex.current
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? buttons.length - 1
        : from === null
          ? (e.key === 'ArrowDown' ? 0 : buttons.length - 1)
          : (from + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
      e.preventDefault()
      walkIndex.current = next
      buttons[next]?.focus()
    }
    /* jscpd:ignore-end */
    // A pointerdown inside a cross-origin iframe (a sandboxed HTML preview)
    // never reaches this document; the focus move it causes blurs the window
    // instead. Only that case closes: an app or tab switch leaves the
    // document's focus where it was, so activeElement is not an iframe.
    const onWindowBlur = (): void => {
      if (document.activeElement instanceof HTMLIFrameElement) dismiss()
    }
    document.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('blur', onWindowBlur)
    return () => {
      document.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('blur', onWindowBlur)
    }
  }, [open, dismiss])

  const dropdownMenuContentHandlers = {
    onClick: (event) => { event.stopPropagation() },
  } satisfies React.ComponentProps<typeof DropdownMenuContent>
  return (
    <DropdownMenu open={open} modal={false}>
      <span ref={rootRef} className={clsx('relative inline-flex', className)}>
        {anchor}
        <DropdownMenuTrigger asChild>
          <span aria-hidden="true" className="pointer-events-none absolute inset-0" />
        </DropdownMenuTrigger>
      </span>
      {open && (
        <DropdownMenuContent ref={listRef} align={align} portal={portal} collisionPadding={12}
          onOpenAutoFocus={preservePanelFocus} onCloseAutoFocus={preservePanelFocus}
          className={clsx('flex flex-col overflow-hidden', !listClassName && 'w-max max-w-[min(360px,calc(100vw-24px))]', listClassName)}
          {...dropdownMenuContentHandlers}>
          {header !== undefined && (
            <div className="shrink-0 p-1" onKeyDown={(event) => { event.stopPropagation() }}>{header}</div>
          )}
          <DropdownMenuGroup className="min-h-0 overflow-y-auto">
            {items.map((entry) => {
              if (isSeparator(entry)) return <DropdownMenuSeparator key={entry.id} />
              if (isLabel(entry)) return <DropdownMenuLabel key={entry.id}>{entry.text}</DropdownMenuLabel>
              const selected = entry.id === selectedId
              const dropdownMenuItemHandlers = {
                onSelect: (event) => {
                  event.preventDefault()
                  onSelect(entry.id)
                  refocusAfterSelection()
                },
              } satisfies React.ComponentProps<typeof DropdownMenuItem>
              return (
                <DropdownMenuItem key={entry.id} disabled={entry.disabled} aria-current={selected || undefined}
                  variant={entry.danger === true ? 'destructive' : 'default'}
                  {...dropdownMenuItemHandlers}>
                  {entry.icon}
                  <span className="min-w-0 flex-1 truncate">{entry.label}</span>
                  {selected && <IconCheckOutlineRegular />}
                </DropdownMenuItem>
              )
            })}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      )}
    </DropdownMenu>
  )
}
