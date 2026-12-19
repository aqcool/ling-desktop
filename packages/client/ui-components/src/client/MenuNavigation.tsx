import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type {
  CSSProperties, FocusEvent as ReactFocusEvent, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent, ReactNode, RefObject,
} from 'react'
import { DropdownMenuContent, DropdownMenuSub } from './components/ui/dropdown-menu.tsx'
import clsx from 'clsx'
import { useMenuSubmenu, menuHoverAllowed } from './useMenuSubmenu.ts'
import { MenuRow, menuIconColumns, renderMenuDecoration } from './MenuRow.tsx'
import { SubmenuPanel } from './SubmenuPanel.tsx'
import { usePointerGrace } from './pointer-grace.ts'
import { isBehindModal } from './useModalLayer.ts'
import { observeComposition } from './keyboard-composition.ts'
import { focusWithoutRing } from './focus.ts'
import { touchModality } from './input-modality.ts'
import { SearchField } from './SearchField.tsx'
import css from './Menu.styles.ts'

/** Context menu transitions shared with the overlay lifecycle. */
export const MENU_TRANSITION_MS = Object.freeze({ enter: 40, dismiss: 80, replace: 10, prepare: 20 })

// The opener may be a split button, a search field or a context-menu target.
function keepFocus(event: Event): void { event.preventDefault() }

function frameInset(): number {
  const style = getComputedStyle(document.documentElement)
  const top = style.getPropertyValue('--dsh-frame-overlay-top')
  const inset = top.startsWith('calc(') ? Number.parseFloat(style.getPropertyValue('--dsh-frame-top-clearance')) + 20 : Number.parseFloat(top)
  return Math.max(12, inset || 0)
}

/** Selectable row (optionally with a nested submenu). */
export interface MenuItem {
  id: string
  label: ReactNode
  disabled?: boolean
  /** Effective binding supplied by the command owner; omitted for unbound actions. */
  shortcut?: { keys: readonly string[]; aria?: string | undefined }
  /** Leading icon (figma .Menu_cell gap 8). */
  icon?: ReactNode
  /** Destructive row: error-colored text/icon and danger hover fill. */
  danger?: boolean
  /** Child choices opened by hover, focus, click, or ArrowRight; placement follows available space. */
  submenu?: readonly MenuEntry[]
}

/** Hairline between item groups (not selectable). */
export interface MenuSeparator {
  type: 'separator'
  id: string
}

/** Non-interactive heading row above a group of items. */
export interface MenuLabel {
  type: 'label'
  id: string
  text: string
}

/** One primary-menu entry: a row, a separator, or a heading label. */
export type MenuEntry = MenuItem | MenuSeparator | MenuLabel

/** Props for one component-rendered menu row. */
export interface MenuRowOptions {
  /** Visible row label. */
  children: ReactNode
  /** Effective binding supplied by the command owner; omitted for unbound actions. */
  shortcut?: MenuItem['shortcut']
  /** Leading icon (figma .Menu_cell gap 8). */
  icon?: ReactNode
  /** Whether this row identifies the currently displayed page or view. */
  current?: boolean
  /** Whether the row cannot be activated. */
  disabled?: boolean
  /**
   * Why the disabled row cannot be activated. The row then stays hoverable and
   * focusable, shows the reason in a tooltip, and exposes it as the row's
   * description; an enabled row ignores it.
   */
  disabledReason?: string | undefined
  /** Destructive row: error-colored text/icon and danger hover fill. */
  danger?: boolean
  /**
   * Start a new group: a hairline above this row, the same one a
   * `{ type: 'separator' }` data entry draws. It comes and goes with the row,
   * so a row that renders nothing leaves no stray line; a data separator
   * directly before it draws no second line, and the list's first row draws none.
   */
  separatorBefore?: boolean
  /** Row activation (click, Enter, or Tab on the focused row). */
  onSelect: () => void
}

/** Buttons reachable by keyboard within a menu row group. */
function menuButtons(container: HTMLElement | null): HTMLElement[] {
  return Array.from(container?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([data-disabled]):not(:disabled), button:not(:disabled)') ?? [])
}

/** One data row, with its pointer, focus, and activation handlers bound to that entry. */
function MenuEntryRow({ entry, reserveIcon, selected, selection, submenu, onSelect }: {
  readonly entry: MenuItem
  readonly reserveIcon: boolean
  readonly selected: boolean
  readonly selection: 'check' | 'fill'
  readonly submenu: ReturnType<typeof useMenuSubmenu>
  readonly onSelect: ((id: string) => void) | undefined
}) {
  const hasSub = entry.submenu !== undefined && entry.submenu.length > 0
  const enter = useCallback((event: ReactPointerEvent<HTMLDivElement>): void => {
    if (!menuHoverAllowed(event) || entry.disabled) return
    const trigger = event.currentTarget.querySelector<HTMLElement>('[role="menuitem"]')
    if (trigger !== null) submenu.openChild(entry.id, trigger)
  }, [entry.disabled, entry.id, submenu])
  const leave = useCallback((event: ReactPointerEvent<HTMLDivElement>): void => { if (menuHoverAllowed(event)) submenu.leave() }, [submenu])
  const focus = useCallback((event: ReactFocusEvent<HTMLDivElement>): void => {
    submenu.focusParent(entry.id, event.currentTarget)
  }, [entry.id, submenu])
  const activate = useCallback((event: ReactMouseEvent<HTMLDivElement>): void => {
    if (hasSub) {
      event.preventDefault()
      submenu.openChild(entry.id, event.currentTarget, true)
    } else onSelect?.(entry.id)
  }, [entry.id, hasSub, onSelect, submenu])
  return (
    <MenuRow icon={entry.icon} reserveIcon={reserveIcon}
      disabled={entry.disabled} danger={entry.danger} shortcut={entry.shortcut}
      selected={selected} selection={selection}
      aria-haspopup={hasSub ? 'menu' : undefined}
      aria-expanded={hasSub ? submenu.entry?.id === entry.id && !submenu.hidden : undefined}
      wrapperProps={hasSub ? { onPointerEnter: enter, onPointerLeave: leave } : undefined}
      onFocus={hasSub ? focus : undefined}
      onClick={activate}>{entry.label}</MenuRow>
  )
}

/**
 * Coordinate an anchored shadcn dropdown with the application keyboard and focus stack. While the list is open its keys mirror the
 * composer's: Tab settles the focused row — from the trigger, Tab enters the
 * list instead — and Escape or Shift+Tab close it and return focus to the
 * anchor's first button, and selecting a row does the same — the rows unmount
 * with the list. Only a keyboard on the trigger or inside the list is
 * intercepted; Tab presses elsewhere on the page stay the browser's. Escape
 * first returns from a visible child, while ArrowRight enters and ArrowLeft returns.
 * When neither side fits, click or ArrowRight opens a single-panel child page;
 * focus alone retains the parent page.
 * @param props.contextual - cursor positioning, context dismissal, and per-divider icon alignment.
 * @param props.exiting - retain an inert popup during dismissal or replacement fade.
 * @param props.returnFocus - original control captured before asynchronous menu preparation.
 * @param props.isExternalTrigger - recognizes external controls whose pointer presses should not dismiss;
 * omitted, every press outside the anchor and menu panels dismisses.
 * @param props.autoFocus - focus the first focusable row on open when `search` is omitted.
 * With `search`, the search settings determine initial focus. Arrow keys navigate either way.
 * @param props.open - whether the list is showing (owner-controlled).
 * @param props.anchor - the trigger element (rendered by the caller).
 * @param props.items - selectable data rows and optional separators (default none; with no `children` either, the list is empty).
 * @param props.submenuBackLabel - localized single-panel return label; omitted uses the caller's
 * parent-row label beside a back arrow, without selecting that row.
 * @param props.selectedId - row shown as selected.
 * @param props.selectedIds - rows shown as selected when a menu contains independent option groups.
 * @param props.onSelect - data-row activation callback (not called for disabled rows or submenu parents that only open children).
 * @param props.onClose - invoked on outside click, on activating another popup
 * trigger (an `aria-haspopup` control outside this menu that
 * `isExternalTrigger` does not claim) even when that trigger stops its
 * pointer presses, on Escape, or on a window blur that moved focus into an
 * iframe (the only signal a pointerdown inside a cross-origin iframe leaves).
 * @param props.align - list alignment against the anchor (default 'start').
 * @param props.side - open below (`bottom`, default) or above (`top`) the anchor.
 * @param props.portal - render the dropdown in document.body to escape clipping ancestors.
 * @param props.closeOnPointerLeave - close the list once the pointer has left
 * both trigger and list for the pointer grace (default false keeps it open
 * until outside click/Escape/selection). The grace makes the 4px trigger->list
 * gap and a brief overshoot survivable; coming back cancels the close.
 * @param props.dense - reduce vertical row spacing without changing the standard typography or card width.
 * @param props.compact - use reduced menu typography and spacing.
 * @param props.anchorRef - external element used as the CSS anchor in portal mode.
 * @param props.anchorPoint - client viewport coordinates captured when a context menu opens.
 * @param props.minWidthFromAnchor - in portal mode, keep the menu at least as wide as its anchor, bounded by viewport margins.
 * @param props.footer - rows pinned below the scrolling items area, separated
 * by a hairline; contextual menus reuse an explicit leading separator. These rows stay visible while the items above scroll.
 * @param props.search - controlled field above the rows. It focuses on open unless
 * `skipAutoFocusOnTouch` is set and opened by touch. Enter activates the first available
 * result in the scrolling rows. `clearLabel` enables a clear button that restores input focus.
 * The owner filters `items` and provides the labels and empty message.
 * @param props.maxVisibleRows - cap the scrolling viewport at this many row heights.
 * @param props.entries - component rows rendered after `items` in the same
 * list, each a `role="menuitem"` button using a DropdownMenuItem; they
 * share the keyboard walk, the submenu exclusivity, and the post-selection
 * focus return.
 * @param props.selection - how a selected row is marked: a trailing check
 * (`'check'`, default — figma .Menu_cell) or the hover fill held on the row
 * with no check (`'fill'`, for icon-labelled rows where a trailing glyph
 * crowds the cell).
 * @param props.className - extra class on the anchor wrapper span.
 * @param props.listClassName - extra class on the dropdown card itself; the
 * only style hook that reaches a portaled list, which renders under
 * document.body outside the owner's DOM subtree.
 * @returns anchor wrapper with the conditional list.
 */
export function MenuNavigation({ open, anchor, items = [], entries, children, submenuBackLabel, selectedId, selectedIds, onSelect, onClose, align = 'start', side = 'bottom', portal = false, closeOnPointerLeave = false, dense = false, compact = false, autoFocus = false, selection = 'check', anchorRef, anchorPoint, minWidthFromAnchor = false, footer, search, maxVisibleRows, className, listClassName, contextual = false, exiting, returnFocus, isExternalTrigger }: {
  open: boolean
  /** Pointer-positioned popup: cursor clearance, grouped icons, and context gestures. */
  contextual?: boolean
  /** Recognizes external triggers exempt from outside dismissal; omitted exempts no external nodes. */
  isExternalTrigger?: (node: Node) => boolean
  /** Resolve the original control for focus restoration and inert/hidden dismissal. */
  returnFocus?: (() => HTMLElement | null) | undefined
  /** Retain a dismissed context popup during its short fade. */
  exiting?: 'dismiss' | 'replace' | undefined
  autoFocus?: boolean
  anchor: ReactNode
  items?: readonly MenuEntry[]
  /** Localized return action; omitted uses the caller's parent label with a back arrow. */
  submenuBackLabel?: string | undefined
  entries?: ReactNode
  children: (navigation: {
    anchor: ReactNode
    anchorProps: React.ComponentProps<'span'>
    triggerProps: React.ComponentProps<'span'> | undefined
    content: React.ComponentProps<typeof DropdownMenuContent> | undefined
  }) => ReactNode
  footer?: readonly MenuEntry[]
  search?: {
    label: string
    /** Localized label for the optional clear button. */
    clearLabel?: string | undefined
    value: string
    onChange: (value: string) => void
    emptyMessage?: string | undefined
    /** Leave the search field unfocused when touch opens the menu. */
    skipAutoFocusOnTouch?: boolean
  } | undefined
  maxVisibleRows?: number | undefined
  selectedId?: string | undefined
  selectedIds?: readonly string[] | undefined
  onSelect?: (id: string) => void
  onClose: () => void
  align?: 'start' | 'end'
  side?: 'bottom' | 'top' | 'right'
  portal?: boolean
  closeOnPointerLeave?: boolean
  dense?: boolean
  compact?: boolean
  selection?: 'check' | 'fill'
  anchorRef?: RefObject<HTMLElement | null> | undefined
  /** Client coordinates captured for this opening; Safari offsets are applied once. */
  anchorPoint?: { readonly x: number; readonly y: number } | undefined
  minWidthFromAnchor?: boolean
  className?: string | undefined
  listClassName?: string | undefined
}) {
  const rootRef = useRef<HTMLSpanElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const searchRowsRef = useRef<HTMLDivElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const searchFieldRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const hasSearch = search !== undefined
  const hasSearchClear = search?.clearLabel !== undefined
  const skipAutoFocusOnTouch = search?.skipAutoFocusOnTouch === true
  const openedByTouch = useRef(false)
  const menuId = useId()
  const pointX = anchorPoint?.x
  const pointY = anchorPoint?.y
  const point = useMemo(() => {
    if (pointX === undefined || pointY === undefined) return undefined
    // WebKit reports client coordinates from the visual origin; fixed CSS uses
    // the layout origin. Subsequent panning must not move this captured point.
    const visualOrigin = open && typeof window.CSS !== 'undefined'
      && window.CSS.supports('-webkit-backdrop-filter', 'none')
    const viewport = visualOrigin ? window.visualViewport : undefined
    return { x: pointX + (viewport?.offsetLeft ?? 0), y: pointY + (viewport?.offsetTop ?? 0) }
  }, [open, pointX, pointY])
  useLayoutEffect(() => {
    const trigger = returnFocus?.()
    if (!open || !contextual || trigger == null) return
    const previous = trigger.getAttribute('aria-controls')
    trigger.setAttribute('aria-controls', [previous, menuId].filter(Boolean).join(' '))
    return () => {
      if (previous === null) trigger.removeAttribute('aria-controls')
      else trigger.setAttribute('aria-controls', previous)
    }
  }, [open, contextual, returnFocus, menuId])
  /** Index the arrow walk last focused, the resume point when focus left the rows. */
  const walkIndex = useRef<number | null>(null)
  /**
   * The control that had the keyboard when this menu opened — its own trigger,
   * which an anchor that wraps several controls (a split button) would not be
   * able to name by position.
   */
  const triggerRef = useRef<HTMLElement | null>(null)
  const selectingWithTab = useRef(false)

  /**
   * Hand the keyboard back to the trigger that opened the menu — or, when the
   * anchor never held it, to the anchor's first button. Focus left on a removed
   * row otherwise falls to the page body, where the next Tab restarts from the
   * top of the page.
   * @param navigation - whether explicit keyboard traversal should retain its focus indicator.
   */
  const refocusAnchor = useCallback((navigation = false): void => {
    const remembered = triggerRef.current
    const trigger = returnFocus?.() ?? (remembered?.isConnected ? remembered : anchorRef?.current) ?? null
    const target = trigger !== null && document.contains(trigger) && !(trigger as HTMLButtonElement).disabled
      ? trigger : rootRef.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')
    if (target == null) return
    if (navigation) target.focus()
    else focusWithoutRing(target)
  }, [anchorRef, returnFocus])

  /**
   * Post-selection focus, for the paths where the rows unmount with the list.
   * A selection whose owner keeps the menu open is left alone, and so is an
   * owner that moved focus itself (a presented file card hands it to its
   * preview button): only a keyboard left on the closing list (or on the body
   * its removal produced) comes back to the trigger.
   */
  const refocusAfterSelection = useCallback((): void => {
    const navigation = selectingWithTab.current
    queueMicrotask(() => {
      if (openRef.current && exitingRef.current === undefined) return
      const active = document.activeElement
      if (active === null || active === document.body || listRef.current?.contains(active) === true
        || submenuEvents.current.contains(active)) refocusAnchor(navigation)
    })
  }, [refocusAnchor])
  const exitingRef = useRef(exiting)
  exitingRef.current = exiting
  const openRef = useRef(open)
  openRef.current = open
  const submenu = useMenuSubmenu({ open: open && exiting === undefined, items, footer, listRef, searchRowsRef, refocusAnchor })
  const submenuEvents = useRef<Pick<typeof submenu, 'contains' | 'activeList' | 'returnToParent'>>(submenu)
  submenuEvents.current = submenu
  const close = useRef(onClose)
  close.current = onClose
  const anchorName = `--dsh-menu-trigger-${menuId.replace(/[^\w-]/g, '')}`
  const [externalAnchor, setExternalAnchor] = useState<HTMLElement | null>(null)
  const positioned = !portal || anchorRef === undefined || externalAnchor !== null
  // External refs can attach after this component or replace their element
  // without changing ref identity. Publish the anchor after all refs commit.
  useEffect(() => {
    if (!open || !portal || anchorRef === undefined) {
      setExternalAnchor(null)
      return
    }
    const element = anchorRef.current
    setExternalAnchor(element)
    if (element === null) return
    const previous = element.style.getPropertyValue('anchor-name')
    const priority = element.style.getPropertyPriority('anchor-name')
    element.style.setProperty('anchor-name', anchorName)
    return () => { element.style.setProperty('anchor-name', previous, priority) }
  })
  useEffect(() => {
    if (!open || !portal || exiting !== undefined) return
    const currentAnchor = (): HTMLElement | null => returnFocus?.() ?? (anchorRef === undefined ? rootRef.current : anchorRef.current)
    const element = currentAnchor()
    if (element === null) return
    let dismissed = false
    const check = (): void => {
      const current = currentAnchor()
      if (dismissed || (current !== null && current.isConnected && current.closest('[inert], [hidden]') === null)) return
      dismissed = true
      close.current()
    }
    const observer = new MutationObserver(check)
    observer.observe(element.ownerDocument.documentElement, {
      subtree: true, childList: true, attributes: true, attributeFilter: ['inert', 'hidden'],
    })
    check()
    return () => { observer.disconnect() }
  }, [open, portal, exiting, anchorRef, externalAnchor, returnFocus])
  const { arm: armClose, cancel: cancelClose } = usePointerGrace(onClose)

  // Opening remembers where the keyboard was, so closing can hand it back to
  // that control — an anchor wrapping several (a split button) cannot be asked
  // for it by position. Declared before the autoFocus effect so the capture
  // sees the trigger, not the row autoFocus is about to focus.
  useEffect(() => {
    if (!open) return
    openedByTouch.current = touchModality()
    const active = document.activeElement
    triggerRef.current = active instanceof HTMLElement && active !== document.body
      && (anchorRef !== undefined || anchorPoint !== undefined || rootRef.current?.contains(active) === true)
      ? active : null
  }, [open])

  const focusSearch = useCallback((event: Event) => {
    event.preventDefault()
    if (open && positioned && exiting === undefined && hasSearch
      && !(skipAutoFocusOnTouch && openedByTouch.current)
      && !isBehindModal(triggerRef.current ?? rootRef.current)) {
      searchRef.current?.focus({ preventScroll: true })
    }
  }, [open, positioned, exiting, hasSearch, skipAutoFocusOnTouch])

  useEffect(() => {
    if (!open || !positioned || exiting !== undefined || !autoFocus || hasSearch
      || listRef.current?.contains(document.activeElement) || submenu.contains(document.activeElement)) return
    const first = menuButtons(listRef.current)[0]
    walkIndex.current = first === undefined ? null : 0
    if (first !== undefined) focusWithoutRing(first)
  }, [open, autoFocus, hasSearch, items.length, footer?.length, positioned, exiting])

  useEffect(() => {
    if (!open || exiting !== undefined) {
      walkIndex.current = null
      return
    }
    const composition = observeComposition(document)
    const onPointerDown = (e: PointerEvent) => {
      if (!(e.target instanceof Node) || (contextual && e.button === 2)) return
      // The portaled list is outside the anchor subtree; check both.
      if (rootRef.current?.contains(e.target) === true || anchorRef?.current?.contains(e.target) === true) return
      if (isExternalTrigger?.(e.target) === true) return
      if (listRef.current?.contains(e.target) === true || submenuEvents.current.contains(e.target)) return
      onClose()
    }
    // Activating another popup trigger closes this menu even when that trigger
    // isolates its presses from its owners, as the shared context-menu button
    // does: its pointerdown never reaches the listener above, so the
    // activating click is caught in the capture phase instead.
    const onOtherTrigger = (e: MouseEvent) => {
      const trigger = e.target instanceof Element ? e.target.closest('[aria-haspopup]') : null
      if (trigger === null || rootRef.current?.contains(trigger) === true || anchorRef?.current?.contains(trigger) === true) return
      if (isExternalTrigger?.(trigger) === true) return
      if (listRef.current?.contains(trigger) === true || submenuEvents.current.contains(trigger)) return
      onClose()
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (composition.guards(e) || isBehindModal(triggerRef.current ?? rootRef.current)
        || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return
      // Where the keyboard is, computed once: the menu owns it when it holds a
      // row or sits on its anchor region.
      const focused = document.activeElement
      const inSearch = focused !== null && focused === searchRef.current
      const onClearSearch = !inSearch && searchFieldRef.current?.contains(focused) === true
      const insideList = listRef.current?.contains(focused) === true || submenuEvents.current.contains(focused)
      const anchored = focused === returnFocus?.() || anchorRef?.current?.contains(focused) === true
        || rootRef.current?.contains(focused) === true || insideList || (hasSearch && focused === triggerRef.current)
      if (inSearch && e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault()
        if (!e.repeat) menuButtons(viewportRef.current).find(button =>
          button.getAttribute('role') === 'menuitem' && button.getAttribute('aria-disabled') !== 'true')?.click()
        return
      }
      if (e.key === 'Escape' && !e.shiftKey) {
        e.preventDefault()
        if (e.repeat) return
        if (submenuEvents.current.returnToParent()) return
        // Closing hands the keyboard back when the menu had it — and, as this
        // primitive always did for autoFocus menus, when it held the keyboard
        // and lost it again (a row that unmounted under it).
        onClose()
        if (anchored || autoFocus) refocusAnchor()
      }
      if (e.key === 'ArrowLeft' && anchored && submenuEvents.current.returnToParent()) {
        e.preventDefault()
        return
      }
      if (e.key === 'ArrowRight' && insideList && focused instanceof HTMLElement
        && focused.getAttribute('aria-haspopup') === 'menu') {
        e.preventDefault()
        focused.click()
        return
      }
      // Tab settles like Enter and Shift+Tab leaves like Escape, so a menu's
      // keys mean what they mean in the composer. Only a keyboard already on
      // the trigger or inside the list is intercepted: Tab elsewhere on the
      // page keeps the browser's traversal even while a menu is open.
      if (e.key === 'Tab') {
        const list = submenuEvents.current.activeList(focused)
        if (list === null || !anchored) return
        if ((!e.shiftKey && inSearch && hasSearchClear) || (e.shiftKey && onClearSearch)) return
        if (e.shiftKey) {
          e.preventDefault()
          onClose()
          refocusAnchor(true)
          return
        }
        // Tab settles a focused row. Other controls inside the list keep
        // native traversal unless they belong to the search field.
        if (insideList && !inSearch && !onClearSearch) {
          if (focused instanceof Element && focused.getAttribute('role') === 'menuitem') {
            e.preventDefault()
            if (focused.getAttribute('aria-disabled') === 'true') {
              onClose()
              refocusAnchor(true)
              return
            }
            selectingWithTab.current = true
            try { (focused as HTMLElement).click() }
            finally { selectingWithTab.current = false }
          }
          return
        }
        const row = menuButtons(list)[0]
        if (row === undefined) {
          if (inSearch || onClearSearch) {
            e.preventDefault()
            searchRef.current?.focus()
          }
          return
        }
        e.preventDefault()
        row.focus()
        walkIndex.current = 0
        return
      }
      // Arrows walk the list whether or not the menu focused its first item on
      // open, so `autoFocus` chooses only that entry behavior. A keyboard still
      // on the anchor enters at the end the step comes from — unless it already
      // walked, in which case the walk resumes where it left off. The walk resumes
      // from where it last put focus, not from `document.activeElement`: a row
      // that refused focus (a hidden portal frame, a detached node) would
      // otherwise re-enter at the near end on every press and the walk would
      // alternate between two rows.
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
      if (inSearch && (e.key === 'Home' || e.key === 'End')) return
      const list = submenuEvents.current.activeList(focused)
      if (list === null || !anchored) return
      const buttons = menuButtons(list)
      if (buttons.length === 0) return
      const index = buttons.indexOf(focused as HTMLElement)
      const from = index >= 0 ? index : inSearch || onClearSearch ? null : walkIndex.current
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? buttons.length - 1
        : from === null
          ? (e.key === 'ArrowDown' ? 0 : buttons.length - 1)
          : (from + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
      e.preventDefault()
      walkIndex.current = next
      buttons[next]?.focus()
    }
    // A pointerdown inside a cross-origin iframe (a sandboxed HTML preview)
    // never reaches this document; the focus move it causes blurs the window
    // instead. Only that case closes: an app or tab switch leaves the
    // document's focus where it was, so activeElement is not an iframe.
    const onWindowBlur = () => {
      if (document.activeElement instanceof HTMLIFrameElement) onClose()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('click', onOtherTrigger, true)
    const onEscape = (event: KeyboardEvent): void => { if (event.key === 'Escape') onKeyDown(event) }
    const onOtherKey = (event: KeyboardEvent): void => { if (event.key !== 'Escape') onKeyDown(event) }
    document.addEventListener('keydown', onOtherKey, true)
    window.addEventListener('keydown', onEscape, true)
    window.addEventListener('blur', onWindowBlur)
    return () => {
      composition.dispose()
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('click', onOtherTrigger, true)
      document.removeEventListener('keydown', onOtherKey, true)
      window.removeEventListener('keydown', onEscape, true)
      window.removeEventListener('blur', onWindowBlur)
    }
  }, [open, onClose, autoFocus, hasSearch, hasSearchClear, contextual, exiting, anchorRef, returnFocus, isExternalTrigger])

  useLayoutEffect(() => {
    if (exiting === 'dismiss' && listRef.current?.contains(document.activeElement)) refocusAnchor()
  }, [exiting])

  // A close from selection/Escape/outside click outruns a pending grace close;
  // left armed it would shut a list reopened inside the grace window. Its own
  // effect, not the listener effect above: that one re-runs on every `onClose`
  // identity change and would cancel the grace mid-transit.
  useEffect(() => {
    if (!open) cancelClose()
  }, [open, cancelClose])

  const itemColumns = menuIconColumns(items, contextual)
  const footerColumns = menuIconColumns(footer ?? [], contextual)
  const renderEntry = (entry: MenuEntry, columns: ReadonlySet<MenuEntry>) => {
    if ('type' in entry) return renderMenuDecoration(entry)
    const row = <MenuEntryRow key={entry.id} entry={entry} reserveIcon={columns.has(entry)}
      selected={entry.id === selectedId || selectedIds?.includes(entry.id) === true} selection={selection}
      submenu={submenu} onSelect={onSelect} />
    if (!entry.submenu?.length) return row
    const child = submenu.entry?.id === entry.id && exiting === undefined ? submenu.entry : undefined
    return (
      <DropdownMenuSub key={entry.id} open={child !== undefined}>
        {row}
        {child !== undefined && <SubmenuPanel entry={child} submenu={submenu} compact={compact} dense={dense} contextual={contextual}
          backLabel={submenuBackLabel ?? child.label} onSelect={onSelect} onClose={onClose} afterSelection={refocusAfterSelection} />}
      </DropdownMenuSub>
    )
  }

  const keepNativeKeys = useCallback((event: React.KeyboardEvent): void => {
    if (event.key === 'Tab' || searchFieldRef.current?.contains(event.target as Node)) event.stopPropagation()
  }, [])
  const rows = <>
    <div onKeyDown={keepNativeKeys} ref={viewportRef} className={css.viewport} role="presentation">
      {items.map(entry => renderEntry(entry, itemColumns))}
      {entries}
    </div>
    {footer !== undefined && footer.length > 0 && (
      <div data-slot="dropdown-menu-footer" className={css.footer} role="presentation">
        {footer.map(entry => renderEntry(entry, footerColumns))}
      </div>
    )}
  </>
  const visible = exiting === undefined && !submenu.page
  // The search view nests its rows in one scroll box, so that box only carries the menu role when a row exists.
  const searchRowsRole = visible && (items.length > 0 || entries != null || !!footer?.length) ? 'menu' : undefined
  const cardStyle: CSSProperties & { '--dsh-menu-visible-rows'?: number } = {
    minWidth: minWidthFromAnchor ? 'min(var(--radix-dropdown-menu-trigger-width), calc(100vw - 24px))' : undefined,
    ...(maxVisibleRows === undefined ? {} : { '--dsh-menu-visible-rows': maxVisibleRows }),
  }
  const updateSearch = useCallback((value: string): void => {
    if (viewportRef.current !== null) viewportRef.current.scrollTop = 0
    search?.onChange(value)
  }, [search])
  const clearSearch = useCallback((): void => {
    updateSearch('')
    searchRef.current?.focus({ preventScroll: true })
  }, [updateSearch])

  const stopListClick = useCallback((event: ReactMouseEvent<HTMLDivElement>): void => {
    event.stopPropagation()
    const row = event.target instanceof Element ? event.target.closest('[role="menuitem"]') : null
    if (row !== null && row.getAttribute('aria-haspopup') !== 'menu') refocusAfterSelection()
  }, [refocusAfterSelection])

  const dismissFromContextMenu = useCallback((event: ReactMouseEvent<HTMLDivElement>): void => {
    event.preventDefault()
    event.stopPropagation()
    onClose()
  }, [onClose])

  const collapseFromHover = useCallback((event: ReactPointerEvent<HTMLDivElement>): void => {
    if (menuHoverAllowed(event)) submenu.collapseFrom(event)
  }, [submenu])

  const contentProps = {
    portal,
    side,
    align,
    collisionPadding: { top: portal && !contextual ? frameInset() : 12, left: 12, right: 12, bottom: 12 },
    loop: true,
    onOpenAutoFocus: focusSearch,
    onCloseAutoFocus: keepFocus,
    className: clsx(css.list, listClassName, dense && css.denseList, compact && css.compactList,
      css.scrollable, submenu.page && css.parentPage, portal && 'z-1100'),
    ...(contextual ? { id: menuId } : {}),
    ref: listRef,
    style: {
      ...cardStyle,
      '--dsh-menu-enter': `${MENU_TRANSITION_MS.enter}ms`,
      '--dsh-menu-dismiss': `${MENU_TRANSITION_MS.dismiss}ms`,
      '--dsh-menu-replace': `${MENU_TRANSITION_MS.replace}ms`,
    },
    'data-anchor-side': portal ? side : undefined,
    'data-anchor-align': portal ? align : undefined,
    'data-match-anchor-width': portal && minWidthFromAnchor ? '' : undefined,
    'data-menu-popup': visible && hasSearch ? '' : undefined,
    role: visible && !hasSearch ? 'menu' : undefined,
    inert: exiting !== undefined,
    'aria-hidden': visible ? undefined : true,
    'data-context-menu': contextual ? '' : undefined,
    'data-menu-phase': contextual ? exiting ?? 'enter' : undefined,
    onClick: stopListClick,
    onContextMenu: contextual ? dismissFromContextMenu : undefined,
    onPointerOver: collapseFromHover,
    onFocus: submenu.collapseFrom,
    children: search === undefined ? rows : <>
      <div className="contents" onKeyDown={keepNativeKeys}>
        <SearchField inputRef={searchRef} rootRef={searchFieldRef} className={css.search}
          role="searchbox" aria-label={search.label} placeholder={search.label} value={search.value}
          onChange={updateSearch} clearLabel={search.clearLabel} onClear={clearSearch} />
      </div>
      {search.emptyMessage !== undefined && items.length === 0 && <div role="status" className={css.searchStatus}>{search.emptyMessage}</div>}
      <div ref={searchRowsRef} className={css.searchRows} role={searchRowsRole}>{rows}</div>
    </>,
  }
  const anchorProps = {
    ref: rootRef,
    className: clsx(css.root, className),
    style: point === undefined ? undefined : {
      position: 'fixed', left: point.x, top: Math.max(8, Math.min(point.y, window.innerHeight - 8)), width: 0, height: 0,
    },
    onPointerEnter: closeOnPointerLeave ? cancelClose : undefined,
    onPointerLeave: closeOnPointerLeave ? (event) => { if (open && menuHoverAllowed(event)) armClose() } : undefined,
  } satisfies React.ComponentProps<'span'>
  // External controls own activation. The menu trigger follows the actual anchor
  // without overriding its pointer or keyboard actions.
  const triggerProps = open && positioned ? {
    'aria-hidden': true,
    className: externalAnchor === null
      ? 'pointer-events-none absolute inset-0'
      : 'pointer-events-none fixed [top:anchor(top)] [left:anchor(left)] [width:anchor-size(width)] [height:anchor-size(height)]',
    style: { positionAnchor: externalAnchor === null ? undefined : anchorName },
  } satisfies React.ComponentProps<'span'> : undefined
  return children({ anchor, anchorProps, triggerProps, content: open && positioned ? contentProps : undefined })
}
