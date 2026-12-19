/** Fixed-pitch virtual turn rail with independent activation and scroll controls. */
import { UiTooltip, TooltipTrigger, TooltipContent, UiButton, pulseMotion } from '@deepseek-ai/dsh-client-ui-components/client'
import {
  forwardRef, memo, useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState,
  type ForwardedRef,
} from 'react'
import { defaultRangeExtractor, elementScroll, observeElementOffset, useVirtualizer, type Range } from '@tanstack/react-virtual'
import type { ChatViewSlotProps } from '../contract/slots.ts'
import type { TurnRailItem } from './turn-rail-items.ts'

const SLOT_CLASS = '@container pointer-events-none absolute top-0 left-0 z-[7] h-0 w-[max(0px,calc((100%-var(--dsh-chat-content-width,100%))/2))] [--dsh-chat-end-inset:initial] [[data-conversation-scroll]_&]:sticky'
const FRAME_CLASS = 'pointer-events-auto absolute top-[calc(var(--turn-rail-band)/2)] left-3 w-7 max-h-[min(max(0px,calc(var(--turn-rail-band)-64px)),420px)] -translate-y-1/2 cursor-pointer [contain:layout] [--turn-rail-band:calc(var(--dsh-conversation-viewport-height,100dvh)-var(--dsh-composer-height,152px))] [@container(width<48px)]:hidden [@container(width<74px)]:[[data-conversation-variant="main"]_&]:hidden motion-reduce:animate-none motion-reduce:transition-none motion-reduce:scroll-auto'
const SCROLLER_CLASS = 'relative max-h-[inherit] overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [--dsh-composer-height:initial] [--dsh-conversation-viewport-height:initial] [--turn-rail-band:initial] motion-reduce:animate-none motion-reduce:transition-none motion-reduce:scroll-auto'
const FADE_TOP_CLASS = '[mask-image:linear-gradient(to_bottom,transparent_0,#000_24px,#000_100%)]'
const FADE_BOTTOM_CLASS = '[mask-image:linear-gradient(to_bottom,#000_0,#000_calc(100%-24px),transparent_100%)]'
const FADE_BOTH_CLASS = '[mask-image:linear-gradient(to_bottom,transparent_0,#000_24px,#000_calc(100%-24px),transparent_100%)]'
const MARK_BASE_CLASS = 'absolute inset-x-0 top-0 h-2.5 cursor-pointer rounded-md border-0 bg-transparent p-0 focus-visible:outline-none before:absolute before:top-1/2 before:left-0 before:h-0.5 before:w-5 before:origin-left before:rounded-sm before:bg-border before:transition-[transform,background-color] before:duration-140 before:ease-out before:content-[""] before:[transform:translateY(-50%)_scaleX(0.6)] focus-visible:before:[transform:translateY(-50%)_scaleX(1)] focus-visible:before:bg-[var(--ring,var(--primary))] focus-visible:after:absolute focus-visible:after:inset-y-0 focus-visible:after:left-0 focus-visible:after:w-5 focus-visible:after:rounded-[inherit] focus-visible:after:outline-1 focus-visible:after:outline-solid focus-visible:after:outline-[var(--ring,var(--primary))] focus-visible:after:outline-offset-[-1px] focus-visible:after:content-[""] motion-reduce:before:animate-none motion-reduce:before:transition-none'
const MARK_UNLOADED_CLASS = 'before:[transform:translateY(-50%)_scaleX(0.4)] before:opacity-60'
const MARK_PREVIEW_CLASS = 'before:[transform:translateY(-50%)_scaleX(0.9)] before:bg-muted-foreground'
const MARK_ACTIVE_CLASS = 'before:[transform:translateY(-50%)_scaleX(1)] before:bg-foreground'
const PREVIEW_PROMPT_CLASS = 'line-clamp-1 text-sm font-medium font-sans'
const PREVIEW_RESPONSE_CLASS = 'mt-1 line-clamp-3'

interface TurnNavigatorProps {
  readonly items: readonly TurnRailItem[]
  readonly activeTurn: number | null
  /** Turn whose jump is still paging history in; its mark pulses. */
  readonly busyTurn: number | null
  readonly onNavigate: (item: TurnRailItem) => void
  readonly onHiddenBlur?: () => void
  readonly t: ChatViewSlotProps['t']
}

/** Imperative controls for known turns; unknown turn numbers are ignored. */
export interface TurnNavigatorHandle {
  /** @param turn - turn to activate through the navigation callback. */
  activateTurn(turn: number): void
  /** @param turn - turn to center in the rail without navigating the transcript. */
  scrollToTurn(turn: number): void
}

/** Fixed pitch between neighbouring marks; overflow scrolls inside the frame. */
const TURN_SPACING_PX = 10
/** Rail padding above the first mark and below the last one, per end. */
const RAIL_INSET_PX = 6
/** Fade band the mask reserves at a scrollable end. */
const FADE_PX = 24

function preferredScrollBehavior(): 'auto' | 'smooth' {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    ? 'auto'
    : 'smooth'
}

interface TurnMarkProps extends Pick<TurnNavigatorProps, 'onNavigate' | 't'> {
  readonly item: TurnRailItem
  readonly index: number
  readonly active: boolean
  readonly busy: boolean
  readonly previewId: string | undefined
  readonly registerElement: (element: HTMLButtonElement | null) => void
  readonly onPreview: (turn: number | null) => void
  readonly onFocusChange: (turn: number | null) => void
}

const TurnMark = memo(function TurnMark({
  item, index, active, busy, previewId, registerElement, onNavigate, onPreview, onFocusChange, t,
}: TurnMarkProps) {
  const mark = useRef<HTMLButtonElement>(null)
  const bindMark = useCallback((node: HTMLButtonElement | null) => {
    mark.current = node
    registerElement(node)
  }, [registerElement])
  useLayoutEffect(() => busy ? pulseMotion(mark.current) : undefined, [busy])
  const classes = [MARK_BASE_CLASS]
  if (item.anchor.kind === 'unloaded') classes.push(MARK_UNLOADED_CLASS)
  if (active) classes.push(MARK_ACTIVE_CLASS)
  else if (previewId !== undefined) classes.push(MARK_PREVIEW_CLASS)
  const buttonHandlers = {
    onPointerMove: () => { onPreview(item.turn) },
    onClick: () => { onNavigate(item) },
    onFocus: () => { onFocusChange(item.turn) },
    onBlur: () => { onFocusChange(null) },
  } satisfies React.ComponentProps<typeof UiButton>
  return (
    <UiTooltip open={previewId !== undefined}>
      <TooltipTrigger asChild>
        <UiButton variant="ghost" size="icon-sm"
          ref={bindMark}
          data-index={index}
          type="button"
          className={classes.join(' ')}
          aria-label={t(
            item.anchor.kind === 'loaded' ? 'chat.turnNavigation.jump' : 'chat.turnNavigation.jumpLoad',
            { turn: item.turn },
          )}
          aria-current={active ? 'true' : undefined}
          aria-busy={busy ? 'true' : undefined}
          aria-describedby={previewId}
          {...buttonHandlers}
        />
      </TooltipTrigger>
      <TooltipContent id={previewId} side="right" maxWidth={320}>
        <div className={PREVIEW_PROMPT_CLASS}>
          {item.prompt || t('chat.turnNavigation.turn', { turn: item.turn })}
        </div>
        {item.response !== '' && <div className={PREVIEW_RESPONSE_CLASS}>{item.response}</div>}
      </TooltipContent>
    </UiTooltip>
  )
})

function TurnNavigatorRail(
  { items, activeTurn, busyTurn, onNavigate, onHiddenBlur, t }: TurnNavigatorProps,
  ref: ForwardedRef<TurnNavigatorHandle>,
) {
  const [previewTurn, setPreviewTurn] = useState<number | null>(null)
  const [focusedTurn, setFocusedTurn] = useState<number | null>(null)
  const scrollerRef = useRef<HTMLDivElement | null>(null)
  const initialization = useRef({
    placed: false,
    index: 0,
    follow: null as { index: number; count: number; height: number } | null,
    publishOffset: null as ((offset: number, scrolling: boolean) => void) | null,
  })
  /** While the pointer works the rail, follow must not move it under the hand. */
  const pointerInsideRef = useRef(false)
  const previewId = useId()
  const turnIndexes = useMemo(() => {
    const indexes = new Map<number, number>()
    items.forEach((item, index) => { indexes.set(item.turn, index) })
    return indexes
  }, [items])
  const activeIndex = activeTurn === null ? undefined : turnIndexes.get(activeTurn)
  useLayoutEffect(() => { initialization.current.index = activeIndex ?? 0 }, [activeIndex])
  const focusedIndex = focusedTurn === null ? undefined : turnIndexes.get(focusedTurn)
  const onFocusChange = useCallback((turn: number | null) => {
    setFocusedTurn(turn)
    setPreviewTurn(turn)
  }, [])
  const virtualizer = useVirtualizer<HTMLDivElement, HTMLButtonElement>({
    count: items.length,
    enabled: items.length >= 2,
    directDomUpdates: true,
    directDomUpdatesMode: 'transform',
    useScrollendEvent: true,
    getScrollElement: useCallback(() => scrollerRef.current, []),
    getItemKey: useCallback((index: number) => items[index]?.turn ?? index, [items]),
    estimateSize: () => TURN_SPACING_PX,
    measureElement: () => TURN_SPACING_PX,
    initialRect: { width: 0, height: 0 },
    initialOffset: 0,
    scrollToFn: (offset, options, instance) => {
      if (initialization.current.placed) elementScroll(offset, options, instance)
    },
    observeElementOffset: (instance, notify) => {
      initialization.current.publishOffset = notify
      const dispose = observeElementOffset(instance, notify)
      return () => {
        dispose?.()
        initialization.current.placed = false
        initialization.current.follow = null
        initialization.current.publishOffset = null
      }
    },
    observeElementRect: (instance, notify) => {
      const element = instance.scrollElement
      const Observer = instance.targetWindow?.ResizeObserver
      if (element === null || Observer === undefined) return
      const observer = new Observer(([entry]) => {
        if (entry === undefined) return
        const box = entry.borderBoxSize[0]
        const rect = {
          width: Math.round(box?.inlineSize ?? entry.contentRect.width),
          height: Math.round(box?.blockSize ?? entry.contentRect.height),
        }
        const initial = initialization.current
        if (!initial.placed && rect.height > 0) {
          const max = Math.max(0, instance.getTotalSize() - rect.height)
          const center = initial.index * TURN_SPACING_PX + RAIL_INSET_PX
          const target = Math.max(0, Math.min(max, center - rect.height / 2))
          initial.placed = true
          initial.follow = { index: initial.index, count: instance.options.count, height: rect.height }
          element.scrollTop = target
          initial.publishOffset?.(target, false)
        }
        notify(rect)
      })
      observer.observe(element, { box: 'border-box' })
      return () => { observer.disconnect() }
    },
    paddingStart: RAIL_INSET_PX - TURN_SPACING_PX / 2,
    paddingEnd: RAIL_INSET_PX - TURN_SPACING_PX / 2,
    scrollPaddingStart: FADE_PX,
    scrollPaddingEnd: FADE_PX,
    overscan: 3,
    rangeExtractor: useCallback((range: Range) => {
      const indexes = defaultRangeExtractor(range)
      if (focusedIndex !== undefined) {
        const last = Math.min(range.count - 1, focusedIndex + 1)
        for (let index = Math.max(0, focusedIndex - 1); index <= last; index++) {
          if (!indexes.includes(index)) indexes.push(index)
        }
        indexes.sort((left, right) => left - right)
      }
      return indexes
    }, [focusedIndex]),
  })
  const scrollTop = virtualizer.scrollOffset ?? 0
  const viewHeight = virtualizer.scrollRect?.height ?? 0
  const virtualItems = virtualizer.getVirtualItems()

  const scrollToIndex = useCallback((
    index: number, reveal: 'if-needed' | 'always', behavior: 'auto' | 'smooth' | 'instant' = preferredScrollBehavior(),
  ): void => {
    const item = virtualizer.measurementsCache[index]
    const height = virtualizer.scrollRect?.height ?? 0
    if (item === undefined || height <= 0) return
    const current = virtualizer.scrollOffset ?? 0
    const center = item.start + item.size / 2
    if (reveal === 'if-needed') {
      const { scrollPaddingStart, scrollPaddingEnd } = virtualizer.options
      if (center >= current + scrollPaddingStart && center <= current + height - scrollPaddingEnd) return
    }
    const target = center - height / 2
    const max = Math.max(0, virtualizer.getTotalSize() - height)
    const delta = Math.max(0, Math.min(max, target)) - current
    if (delta !== 0) virtualizer.scrollBy(delta, { behavior })
  }, [virtualizer])

  useImperativeHandle(ref, (): TurnNavigatorHandle => ({
    activateTurn(turn) {
      const index = turnIndexes.get(turn)
      const item = index === undefined ? undefined : items[index]
      if (item !== undefined) onNavigate(item)
    },
    scrollToTurn(turn) {
      const index = turnIndexes.get(turn)
      if (index !== undefined) scrollToIndex(index, 'always')
    },
  }), [items, turnIndexes, onNavigate, scrollToIndex])

  useEffect(() => {
    if (viewHeight <= 0) {
      initialization.current.follow = null
      return
    }
    if (activeIndex === undefined || pointerInsideRef.current) return
    const previous = initialization.current.follow
    if (previous?.index === activeIndex && previous.count === items.length && previous.height === viewHeight) return
    initialization.current.follow = { index: activeIndex, count: items.length, height: viewHeight }
    const behavior = previous?.count === items.length && previous.height === viewHeight
      ? preferredScrollBehavior()
      : 'instant'
    scrollToIndex(activeIndex, 'if-needed', behavior)
  }, [activeIndex, items.length, viewHeight, scrollToIndex])

  if (items.length < 2) return null
  const fadeTop = scrollTop > 1
  const fadeBottom = scrollTop < virtualizer.getTotalSize() - viewHeight - 1
  const fadeClass = fadeTop && fadeBottom
    ? FADE_BOTH_CLASS
    : fadeTop
      ? FADE_TOP_CLASS
      : fadeBottom
        ? FADE_BOTTOM_CLASS
        : ''
  return (
    <div className={SLOT_CLASS}>
      <nav
        className={FRAME_CLASS}
        aria-label={t('chat.turnNavigation.label')}
        onBlur={(event) => {
          // A width change can hide the focused mark without another element taking focus.
          if (event.relatedTarget === null && getComputedStyle(event.currentTarget).display === 'none') onHiddenBlur?.()
        }}
        onPointerEnter={() => { pointerInsideRef.current = true }}
        onPointerLeave={() => {
          pointerInsideRef.current = false
          setPreviewTurn(null)
        }}
      >
        <div ref={scrollerRef} className={fadeClass === '' ? SCROLLER_CLASS : `${SCROLLER_CLASS} ${fadeClass}`}>
          <div ref={virtualizer.containerRef} className="relative">
            {virtualItems.map(({ index, key }) => {
              const item = items[index]
              if (item === undefined) return null
              return (
                <TurnMark
                  key={key}
                  item={item}
                  index={index}
                  active={item.turn === activeTurn}
                  busy={item.turn === busyTurn}
                  previewId={item.turn === previewTurn ? previewId : undefined}
                  registerElement={virtualizer.measureElement}
                  onNavigate={onNavigate}
                  onPreview={setPreviewTurn}
                  onFocusChange={onFocusChange}
                  t={t}
                />
              )
            })}
          </div>
        </div>
      </nav>
    </div>
  )
}

/**
 * Fixed-pitch rail of every known Turn — loaded marks scroll, unloaded marks
 * page history in first — with hover and focus previews. Overflow scrolls
 * inside the frame, gradient fades marking each scrollable end, and the
 * active mark centers only outside the fade-free band while the pointer is
 * elsewhere. Previews follow pointer movement or focus, not scrolling under
 * a stationary pointer.
 */
export const TurnNavigator = memo(forwardRef(TurnNavigatorRail))
