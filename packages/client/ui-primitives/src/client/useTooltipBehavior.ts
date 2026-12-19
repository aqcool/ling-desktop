/** Anchor-preserving tooltips; an optional body portal escapes clipping containers and stacking contexts that cap the bubble's z-index. */

import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react'
import type { ButtonHTMLAttributes } from 'react'
import { useDismissOnOutsidePointer } from './useDismissOnOutsidePointer.ts'
// Tooltips take the wide answer — any key returns to the keyboard. Focus rings read the
// narrower `data-input-modality` attribute the same module publishes.
import { pointerModality } from './input-modality.ts'

/**
 * Suppression channel for nested tooltips: a visible descendant tooltip
 * withdraws the enclosing tooltip while its bubble is shown.
 */
export const TooltipSuppression = createContext<((suppressed: boolean) => void) | null>(null)

function clipped(anchor: HTMLElement): boolean {
  return [anchor, ...anchor.querySelectorAll<HTMLElement>('*')]
    .some(el => el instanceof HTMLElement && el.scrollWidth > el.clientWidth)
}

export interface TooltipBehavior {
  delayMs?: number | undefined
  focusDelayMs?: number | undefined
  disabled?: boolean | undefined
  openOnClick?: boolean | undefined
  onlyWhenClipped?: boolean | undefined
}

/** Retain click pinning, clipping checks and nested suppression across desktop windows. */
export function useTooltipBehavior({
  delayMs = 0, focusDelayMs = 0, disabled = false, openOnClick = false, onlyWhenClipped = false,
}: TooltipBehavior) {
  const id = useId()
  const [pinned, setPinned] = useState(false)
  const anchor = useRef<HTMLButtonElement | null>(null)
  const [open, setOpen] = useState(false)
  const bubble = useRef<HTMLDivElement | null>(null)
  const showTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Hover and focus are independent triggers: the bubble hides only after
  // BOTH clear (hovering away from a focused anchor must not drop it).
  const triggers = useRef({ hover: false, focus: false })

  // A nested tooltip's bubble owns the pointer position, so this tooltip
  // withdraws its own while a descendant shows one; the state below is set by
  // the descendants this tooltip wraps. Announcing on every visibility change
  // covers hide, disable, and unmount; show() also announces synchronously so
  // a nested pair shown in one commit never paints both bubbles.
  const suppressAncestors = useContext(TooltipSuppression)
  const [suppressed, setSuppressed] = useState(false)
  const announce = useCallback((active: boolean) => { suppressAncestors?.(active) }, [suppressAncestors])
  const visible = open && !disabled
  useEffect(() => {
    announce(visible)
    return () => { announce(false) }
  }, [announce, visible])

  // Disabling mid-hover (e.g. clicking a rail control expands the sidebar)
  // must drop an already-visible bubble: no mouseleave fires.
  const cancelShow = useCallback(() => {
    if (showTimer.current === null) return
    clearTimeout(showTimer.current)
    showTimer.current = null
  }, [])
  useEffect(() => {
    if (pinned && (disabled || !openOnClick)) setPinned(false)
    if (disabled) {
      cancelShow()
      triggers.current = { hover: false, focus: false }
      setOpen(false)
    }
    return cancelShow
  }, [cancelShow, disabled, openOnClick, pinned])

  const show = () => {
    if (disabled) return
    const el = anchor.current
    /* v8 ignore next -- the ref is attached by event time: events fire on the cloned anchor. */
    if (el === null) return
    if (onlyWhenClipped && !clipped(el)) return
    setOpen(true)
    announce(true)
  }
  const showAfterDelay = (delay: number) => {
    cancelShow()
    if (delay <= 0) {
      show()
      return
    }
    showTimer.current = setTimeout(() => {
      showTimer.current = null
      show()
    }, delay)
  }
  const withdraw = useCallback(() => {
    setPinned(false)
    setOpen(false)
    announce(false)
  }, [announce])
  const hide = () => {
    cancelShow()
    if (!triggers.current.hover && !triggers.current.focus && !pinned) withdraw()
  }
  const dismiss = useCallback(() => {
    cancelShow()
    triggers.current = { hover: false, focus: false }
    withdraw()
  }, [cancelShow, withdraw])
  useDismissOnOutsidePointer(anchor, openOnClick && visible, dismiss, bubble)
  useEffect(() => {
    if (!openOnClick || !visible) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' && event.key !== 'Tab') return
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation() }
      dismiss()
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => { document.removeEventListener('keydown', onKeyDown, true) }
  }, [dismiss, openOnClick, visible])

  const triggerEvents: ButtonHTMLAttributes<HTMLButtonElement> = {
    onPointerEnter: (event) => {
      if (event.pointerType === 'touch') return
      if (event.pointerType === 'mouse' && !window.matchMedia('(any-hover: hover)').matches) return
      triggers.current.hover = true
      showAfterDelay(delayMs)
    },
    onPointerLeave: () => {
      triggers.current.hover = false
      cancelShow()
      if (!pinned) withdraw()
    },
    onPointerDown: (event) => {
      if (event.pointerType === 'touch' && !pinned) dismiss()
    },
    onClick: () => {
      triggers.current.focus = false
      cancelShow()
      if (openOnClick && !disabled && !pinned) { setPinned(true); show() }
      else withdraw()
    },
    onFocus: () => {
      if (pointerModality()) return
      triggers.current.focus = true
      showAfterDelay(focusDelayMs)
    },
    onBlur: () => { triggers.current.focus = false; hide() },
  }
  return { id, anchor, bubble, pinned, dismiss, triggerEvents, visible: visible && !suppressed, setSuppressed }
}
