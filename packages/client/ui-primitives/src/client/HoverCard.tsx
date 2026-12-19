import { hoverPlacement } from './HoverCard.styles.ts'
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode, RefObject, SyntheticEvent } from 'react'
import clsx from 'clsx'
import { HoverCard as ShadcnHoverCard, HoverCardContent, HoverCardTrigger } from './components/ui/hover-card.tsx'
import { Button } from './components/ui/button.tsx'
import { writeClipboard } from './clipboard.ts'
import { usePointerGrace } from './pointer-grace.ts'
import { overlayTopMargin } from './overlay-top-margin.ts'
import { HoverCardGroupContext } from './HoverCardGroup.tsx'

/** Preview opacity transition and retained lifetime during dismissal. */
const PREVIEW_FADE_MS = 100
const PREVIEW_MAX_HEIGHT = 420
const PREVIEW_INSET = 24
const INLINE_PREVIEW_WIDTH = 300
const ANCHOR_GAP = 8
const VIEWPORT_MARGIN = 8

/**
 * Render an anchor with a hover-triggered preview card independently of nested tooltips.
 * Touch entry does not open a preview or intercept the anchor's action.
 * @param props.anchor - the hover target (rendered in place inside a wrapper span).
 * @param props.content - card content; the pointer may rest on it, so it is
 * readable and selectable, but it carries no dismissal affordance of its own.
 * @param props.openDelayMs - hover dwell before the card shows (default 500).
 * @param props.variant - compact card beside the anchor's end edge, or its start edge when only that side fits, or
 * below the anchor, else above it, when neither side fits, or in the viewport's bottom end corner when it is too
 * tall for those, which the stylesheet decides by CSS anchor positioning; or a preview above/below it with 24px
 * side insets, a 420px height cap, the frame-top clearance (capped below an anchor inside the top strip), and 100ms
 * opacity transitions.
 * @param props.widthAnchorRef - optional element whose width and horizontal position size the preview.
 * @param props.inline - keep the anchor in prose; show a contained preview on hover or keyboard focus.
 * Its hover region connects the anchor and preview across the visual gap.
 * @param props.fitContent - size an inline card to its content within the usual width cap.
 * @param props.disabled - suppress opening; turning true dismisses an open card,
 * and turning false while a hover-capable pointer remains inside the anchor without an intervening anchor press restarts the dwell delay.
 * @param props.grouped - share first-display dwell across the surrounding list and active portal.
 * Group replacement removes the previous card immediately, including a fading preview.
 * @param props.copyText - optional primary value copied by activation and
 * included in the card's accessible name.
 * @param props.copyLabel - localized accessible activation-label prefix.
 * @param props.copiedLabel - localized visible success label.
 * @param props.side - preferred horizontal side for compact cards (`end` defaults to right in LTR; `start` prefers left).
 * @param props.gap - horizontal gap in pixels between anchor and compact card (defaults to 8).
 * @param props.surface - compact card surface palette (`dark` stays dark in both themes; `theme` follows app light/dark surface).
 * @returns anchor wrapper with the conditional portaled card.
 */
export function HoverCard({
  anchor, content, openDelayMs = 500, disabled = false, grouped = false,
  copyText, copyLabel, copiedLabel, variant = 'compact', widthAnchorRef, inline = false, fitContent = false,
  side = 'end', gap, surface = 'dark',
}: {
  anchor: ReactNode
  /** Inline media preview using the shared menu material and keyboard focus. */
  inline?: boolean
  fitContent?: boolean
  content: ReactNode
  openDelayMs?: number
  disabled?: boolean
  grouped?: boolean
  variant?: 'compact' | 'preview'
  widthAnchorRef?: RefObject<HTMLElement | null>
  /** Preferred horizontal side for compact cards (`end` defaults to right in LTR; `start` prefers left). */
  side?: 'end' | 'start'
  /** Horizontal gap in pixels between anchor and compact card (defaults to 8). */
  gap?: number
  /** Compact card surface palette (`dark` stays dark in both themes; `theme` follows app light/dark surface). */
  surface?: 'dark' | 'theme'
} & ({ copyText?: string | undefined; copyLabel: string; copiedLabel: string } | {
  copyText?: undefined
  copyLabel?: string
  copiedLabel?: string
})) {
  const compact = variant !== 'preview' && !inline
  const rootRef = useRef<HTMLSpanElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const copyHeightRef = useRef<number | null>(null)
  const copyEpochRef = useRef(0)
  const copyingRef = useRef(false)
  const hoveredRef = useRef(false)
  const prevDisabledRef = useRef(disabled)
  const mountedRef = useRef(true)
  const [phase, setPhase] = useState<'closed' | 'open' | 'closing'>('closed')
  const open = phase !== 'closed'
  const closing = phase === 'closing'
  const [copied, setCopied] = useState(false)
  const parentGroup = useContext(HoverCardGroupContext)
  const group = grouped ? parentGroup : null
  const [groupOwner] = useState(() => Symbol('hover-card'))

  const clearCopied = useCallback(() => {
    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current)
      copyTimerRef.current = null
    }
    copyHeightRef.current = null
    setCopied(false)
  }, [])

  const close = useCallback(() => {
    copyEpochRef.current += 1
    clearCopied()
    setPhase(current => variant === 'preview' && current !== 'closed' ? 'closing' : 'closed')
  }, [clearCopied, variant])

  const { arm: armClose, cancel: cancelClose } = usePointerGrace(close)

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const dismissImmediately = useCallback(() => {
    clearTimer()
    cancelClose()
    copyEpochRef.current += 1
    clearCopied()
    setPhase('closed')
  }, [clearTimer, cancelClose, clearCopied])
  // A fading preview still owns the group's visible card until it unmounts or another card replaces it.
  useLayoutEffect(() => {
    if (!open || group === null) return
    if (cardRef.current === null) return
    group.shown(groupOwner, dismissImmediately, cardRef.current)
    return () => { group.release(groupOwner) }
  }, [group, groupOwner, open, dismissImmediately])

  useEffect(() => {
    if (!closing) return
    const timer = setTimeout(() => { setPhase('closed') }, PREVIEW_FADE_MS)
    return () => { clearTimeout(timer) }
  }, [closing])

  // Owner disabling mid-hover (menu opened, drag started, nested control hovered)
  // starts dismissal; re-enabling while a hover-capable pointer remains inside the
  // anchor restarts the dwell delay without requiring another pointerenter.
  useEffect(() => {
    const wasDisabled = prevDisabledRef.current
    prevDisabledRef.current = disabled
    if (disabled) {
      clearTimer()
      cancelClose()
      close()
      return
    }
    if (wasDisabled && hoveredRef.current) {
      cancelClose()
      clearTimer()
      timerRef.current = setTimeout(() => { setPhase('open') }, openDelayMs)
    }
  }, [disabled, openDelayMs, cancelClose, clearTimer, close])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      copyEpochRef.current += 1
      clearTimer()
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current)
        copyTimerRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    if (!open || (variant !== 'preview' && !inline)) return
    const dismiss = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      if (inline) event.stopPropagation()
      clearTimer()
      cancelClose()
      close()
    }
    window.addEventListener('keydown', dismiss, inline)
    return () => { window.removeEventListener('keydown', dismiss, inline) }
  }, [open, variant, inline, cancelClose, close])

  const [preview, setPreview] = useState({ width: 0, offset: 0, top: VIEWPORT_MARGIN })
  useLayoutEffect(() => {
    const wrapper = rootRef.current
    if (!open || wrapper === null) return
    const target = widthAnchorRef?.current ?? wrapper
    const measure = () => {
      if (wrapper.closest('[inert], [hidden]') !== null) { dismissImmediately(); return }
      const rect = wrapper.getBoundingClientRect()
      const bounds = target.getBoundingClientRect()
      setPreview({
        width: Math.max(0, bounds.width - PREVIEW_INSET * 2),
        offset: bounds.left - rect.left + PREVIEW_INSET,
        top: overlayTopMargin(VIEWPORT_MARGIN, rect, ANCHOR_GAP),
      })
    }
    measure()
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    resize?.observe(target)
    window.addEventListener('resize', measure)
    const changes = new MutationObserver(measure)
    for (let node: HTMLElement | null = wrapper; node !== null; node = node.parentElement) {
      changes.observe(node, { attributeFilter: ['hidden', 'inert'] })
    }
    return () => {
      resize?.disconnect()
      changes.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [open, widthAnchorRef, dismissImmediately])

  const copy = async (text: string): Promise<void> => {
    if (copied || copyingRef.current) return
    copyingRef.current = true
    const copyEpoch = copyEpochRef.current
    const accepted = await writeClipboard(text)
    copyingRef.current = false
    const card = cardRef.current
    if (!accepted || !mountedRef.current || copyEpoch !== copyEpochRef.current || card === null) return
    const height = card.offsetHeight
    copyHeightRef.current = height > 0 ? height : null
    setCopied(true)
    copyTimerRef.current = setTimeout(clearCopied, 1000)
  }

  const copyable = copyText !== undefined
  const dismissFromAnchor = (event: SyntheticEvent<HTMLSpanElement>): void => {
    // Portal content is a React child, but its clicks and text selection do not activate the anchor.
    if (cardRef.current?.contains(event.target as Node)) return
    hoveredRef.current = false
    clearTimer()
    cancelClose()
    close()
  }
  const copyFromCard = (event: React.MouseEvent<HTMLDivElement>): void => {
    if (copyText === undefined) return
    const selection = window.getSelection()
    if (event.detail !== 0 && selection !== null && !selection.isCollapsed) {
      for (let i = 0; i < selection.rangeCount; i += 1) {
        if (selection.getRangeAt(i).intersectsNode(event.currentTarget)) return
      }
    }
    void copy(copyText)
  }
  const copyHandlers = { onClick: copyable ? copyFromCard : undefined }
  const card = open && (
    <HoverCardContent
      ref={cardRef}
      {...hoverPlacement(compact, side, gap)}
      alignOffset={compact || inline ? 0 : preview.offset}
      collisionPadding={{ top: preview.top, left: VIEWPORT_MARGIN, right: VIEWPORT_MARGIN, bottom: VIEWPORT_MARGIN }}
      onPointerEnter={cancelClose}
      onPointerLeave={armClose}
      className={clsx(
        'z-100 max-w-[calc(100vw-16px)] overflow-auto [-webkit-app-region:no-drag]',
        compact && surface === 'dark' && 'dark',
        !compact && 'flex flex-col p-0 transition-opacity duration-100 data-[closing]:pointer-events-none data-[closing]:opacity-0 motion-reduce:transition-none',
        copyable && 'relative cursor-pointer',
        copied && 'flex items-center justify-center',
      )}
      {...copyHandlers}
      data-closing={closing || undefined}
      style={{
        width: compact ? undefined : inline ? (fitContent ? 'max-content' : INLINE_PREVIEW_WIDTH) : preview.width,
        maxHeight: `min(${PREVIEW_MAX_HEIGHT}px, var(--radix-hover-card-content-available-height))`,
        minHeight: copied && copyHeightRef.current !== null ? copyHeightRef.current : undefined,
      }}
    >
      {copyable && <Button variant="ghost" type="button" className="pointer-events-none absolute inset-0 h-full w-full p-0"
        aria-label={`${copyLabel}: ${copyText}`} />}
      {copied ? <span className="text-center text-sm" aria-hidden="true">{copiedLabel}</span> : content}
    </HoverCardContent>
  )

  return <ShadcnHoverCard open={open} openDelay={0} closeDelay={0}>
    <HoverCardTrigger asChild>
      <span
        ref={rootRef}
        className={inline ? 'inline' : 'relative block'}
        onFocus={inline ? (event) => {
          if (!disabled && event.target.matches(':focus-visible')) { cancelClose(); setPhase('open') }
        } : undefined}
        onBlur={inline ? (event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) { clearTimer(); cancelClose(); close() }
        } : undefined}
        onPointerEnter={(event) => {
          if (event.pointerType === 'touch') return
          if (event.pointerType === 'mouse' && !window.matchMedia('(any-hover: hover)').matches) return
          hoveredRef.current = true
          if (disabled) return
          // Coming back inside during the grace (the gap, or the card itself)
          // keeps the current card rather than restarting the dwell.
          cancelClose()
          if (open) { setPhase('open'); return }
          clearTimer()
          if (group?.isWarm()) setPhase('open')
          else timerRef.current = setTimeout(() => { setPhase('open') }, openDelayMs)
        }}
        onPointerLeave={() => {
          hoveredRef.current = false
          clearTimer()
          // Leaving a closed card schedules a no-op close; only arm while
          // open, matching Menu's shape.
          if (open) armClose()
        }}
        onPointerDownCapture={dismissFromAnchor}
        onClickCapture={dismissFromAnchor}
      >
        {anchor}
        {open && copyable && <span className="sr-only" role="status">{copied ? copiedLabel : ''}</span>}
      </span>
    </HoverCardTrigger>
    {card}
  </ShadcnHoverCard>
}
