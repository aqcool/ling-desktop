/** Chrome-Network-style overview timeline for focusing the trajectory ledger. */

import {
  memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent,
  type PointerEvent,
} from 'react'
import { TooltipContent, TooltipTrigger, UiTooltip, UiButton } from '@deepseek-ai/dsh-client-ui-components/client'
import type { TrajectoryTurnModel } from './layout.ts'
import type { TrajectoryTranslate } from './locales.ts'
import type { AssistantMetricDetail, TrajectoryCellKind, TrajectoryCellProps } from './trajectory-record.ts'
import {
  deriveTrajectoryTimeline,
  formatTimelineOffset,
  type TrajectoryTimelineMode,
  type TrajectoryTimelineSpan,
  type TrajectoryTimeRange,
} from './timeline.ts'

const ROOT_CLASS = "relative z-[1] isolate flex-none border-b border-solid border-border select-none [&_[role='tooltip']]:text-xs [&_[role='tooltip']]:font-normal [&_[role='tooltip']]:font-sans"
const PLOT_CLASS = 'grid h-[50px] grid-cols-[44px_minmax(0,1fr)] overflow-hidden bg-popover'
const TRACK_CLASS = 'relative cursor-crosshair touch-none overflow-hidden data-[panning=true]:cursor-grabbing focus-visible:outline-1 focus-visible:outline-solid focus-visible:outline-[var(--ring,var(--primary))] focus-visible:-outline-offset-1'
const SPAN_CLASS = 'absolute top-[calc(var(--trajectory-span-lane)*14px)] left-[calc(var(--trajectory-span-left)+var(--trajectory-span-gap))] h-2 w-[max(2px,calc(var(--trajectory-span-width)-var(--trajectory-span-gap)-var(--trajectory-span-gap)))] min-w-[2px] rounded-xs bg-muted-foreground opacity-[0.78] data-[timeline-span=user]:bg-primary data-[timeline-span=context]:bg-[color-mix(in_srgb,var(--color-green-500)_68%,var(--muted-foreground))] data-[timeline-span=message]:[--trajectory-assistant-decoding-color:color-mix(in_srgb,var(--primary)_60%,var(--destructive))] data-[timeline-span=message]:[--trajectory-assistant-ttft-color:color-mix(in_srgb,var(--trajectory-assistant-decoding-color)_54%,var(--popover))] data-[timeline-span=message]:bg-[var(--trajectory-assistant-decoding-color)] data-[timeline-span=message]:opacity-100 data-[timeline-span=message]:data-[assistant-timing=true]:[background:linear-gradient(to_right,var(--trajectory-assistant-ttft-color)_0,var(--trajectory-assistant-ttft-color)_var(--trajectory-assistant-ttft),var(--trajectory-assistant-decoding-color)_var(--trajectory-assistant-ttft),var(--trajectory-assistant-decoding-color)_100%)] data-[timeline-span=tool]:bg-amber-500 data-[timeline-span=tool]:opacity-100 data-[timeline-span=subtool]:bg-amber-500 data-[timeline-span=subtool]:opacity-100 data-[error=true]:bg-destructive data-[equal-duration=true]:w-2 data-[equal-duration=true]:min-w-2 data-[selected=false]:opacity-20 data-[hovered=true]:not-data-[current=true]:z-[1] data-[hovered=true]:not-data-[current=true]:opacity-100 data-[hovered=true]:not-data-[current=true]:shadow-[0_0_0_1px_var(--popover),0_0_0_2px_color-mix(in_srgb,var(--primary)_80%,transparent)] data-[current=true]:z-[1] data-[current=true]:opacity-100 data-[current=true]:shadow-[0_0_0_1px_var(--popover),0_0_0_2px_var(--primary)] data-[search-match=false]:opacity-[0.14]'

const MINIMUM_DRAG_PX = 3
const MINIMUM_ZOOM_OPERATIONS = 4
const EDGE_PAN_ZONE_FRACTION = 0.08
const EDGE_PAN_STEP_FRACTION = 0.025
const MAXIMUM_EDGE_PAN_PX = 32
const TIMELINE_TOOLTIP_DELAY_MS = 500

interface TimelineRecordDetail {
  decodingMs?: number
  durationMs?: number
  startedAt?: number
  ttftMs?: number
}

interface FractionRange {
  start: number
  end: number
}

interface HoverPoint {
  fraction: number
  recordIndex: number | null
}

interface PanGesture {
  anchorClientX: number
  anchorStart: number
  moved: boolean
  pannable: boolean
  pointerId: number
}

function assistantTimingDetail(
  metrics: AssistantMetricDetail | undefined,
): Pick<TimelineRecordDetail, 'ttftMs' | 'decodingMs'> {
  const start = metrics?.stepStartTime
  const first = metrics?.firstTokenTime
  const completed = metrics?.completedTime
  if (
    metrics?.timingRecorded !== true
    || typeof start !== 'number'
    || typeof first !== 'number'
    || typeof completed !== 'number'
    || !Number.isFinite(start)
    || !Number.isFinite(first)
    || !Number.isFinite(completed)
    || first < start
    || completed < first
  ) return {}
  return { ttftMs: first - start, decodingMs: completed - first }
}

function timelineRecordDetail(cell: TrajectoryCellProps): TimelineRecordDetail {
  const durationMs = cell.timeSeconds === null || !Number.isFinite(cell.timeSeconds)
    ? undefined
    : Math.max(0, cell.timeSeconds * 1_000)
  const startedAt = cell.startedAt === null || !Number.isFinite(cell.startedAt)
    ? undefined
    : cell.startedAt
  return {
    ...(durationMs === undefined ? {} : { durationMs }),
    ...(startedAt === undefined ? {} : { startedAt }),
    ...assistantTimingDetail(cell.assistantMetrics),
  }
}

function timelineKindLabel(kind: TrajectoryCellKind, t: TrajectoryTranslate): string {
  switch (kind) {
    case 'system': return t('kind.system')
    case 'user': return t('kind.user')
    case 'context': return t('kind.context')
    case 'compacted': return t('kind.compacted')
    case 'message': return t('kind.assistant')
    case 'tool': return t('kind.tool')
    case 'subtool': return t('kind.subtool')
  }
}

function formatRecordedTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    fractionalSecondDigits: 3,
  })
}

function timelineTooltipLabel(
  kind: TrajectoryCellKind,
  detail: TimelineRecordDetail | undefined,
  t: TrajectoryTranslate,
): string {
  const heading = timelineKindLabel(kind, t)
  if (detail === undefined) return heading
  const duration = detail.durationMs === undefined
    ? null
    : t('timeline.total', { duration: formatTimelineOffset(detail.durationMs, t) })
  const range = detail.startedAt === undefined
    ? null
    : detail.durationMs === undefined
      ? t('timeline.started', { time: formatRecordedTime(detail.startedAt) })
      : `${formatRecordedTime(detail.startedAt)} → ${formatRecordedTime(
        detail.startedAt + detail.durationMs,
      )}`
  const segments = detail.ttftMs === undefined || detail.decodingMs === undefined
    ? null
    : t('timeline.ttftDecoding', {
      ttft: formatTimelineOffset(detail.ttftMs, t),
      decoding: formatTimelineOffset(detail.decodingMs, t),
    })
  const timing = [duration, segments].filter(value => value !== null).join(' · ')
  return [heading, range, timing].filter(value => value !== null && value !== '').join('\n')
}

/** Props for the fixed full-domain overview above the trajectory ledger. */
export interface TrajectoryTimelineProps {
  t: TrajectoryTranslate
  turns: readonly TrajectoryTurnModel[]
  mode: TrajectoryTimelineMode
  range: TrajectoryTimeRange | null
  /** Whether the loaded timeline omits an earlier history prefix. */
  hasEarlierRecords?: boolean
  /** Load one earlier history page from the truncation control. */
  onLoadEarlier?: () => Promise<boolean>
  selectedIndex?: number | null
  /** Record indexes matching the active ledger search, or null without a query. */
  searchMatchIndexes?: ReadonlySet<number> | null
  onRangeChange: (range: TrajectoryTimeRange | null) => void
  /** Select a directly clicked timeline block. */
  onRecordSelect?: (index: number) => void
  /** Bring the nearest record into view after clicking timeline whitespace. */
  onRecordFocus?: (index: number) => void
}

function orderedRange(left: number, right: number): FractionRange {
  return left <= right ? { start: left, end: right } : { start: right, end: left }
}

function clampFraction(value: number): number {
  return Math.min(1, Math.max(0, value))
}

function centeredRange(
  center: number,
  width: number,
  minimum: number,
  maximum: number,
): FractionRange {
  const clampedWidth = Math.min(maximum - minimum, Math.max(0, width))
  const start = Math.min(
    Math.max(center - clampedWidth / 2, minimum),
    maximum - clampedWidth,
  )
  return { start, end: start + clampedWidth }
}

function rangeFraction(
  range: TrajectoryTimeRange,
  start: number,
  duration: number,
  minimum: number,
  maximum: number,
): FractionRange {
  const bounded = orderedRange(
    Math.min(maximum, Math.max(minimum, range.start)),
    Math.min(maximum, Math.max(minimum, range.end)),
  )
  return {
    start: (bounded.start - start) / duration,
    end: (bounded.end - start) / duration,
  }
}

function LaneLabels({ t }: { t: TrajectoryTranslate }) {
  return (
    <div className="relative border-r border-solid border-border text-sm font-normal font-sans text-xs leading-none text-muted-foreground [&>span]:absolute [&>span]:right-[3px] [&>span]:flex [&>span]:h-2 [&>span]:items-center [&>span]:justify-end [&>span]:text-right [&>span:nth-child(1)]:top-[7px] [&>span:nth-child(2)]:top-[21px] [&>span:nth-child(3)]:top-[35px]" aria-hidden="true">
      <span>{t('column.input')}</span>
      <span>{t('column.model')}</span>
      <span>{t('column.tools')}</span>
    </div>
  )
}

function EarlierHistoryBoundary({
  loading,
  onHover,
  onLoad,
  t,
}: {
  loading: boolean
  onHover: () => void
  onLoad: (() => void) | undefined
  t: TrajectoryTranslate
}) {
  const loadingEarlierAriaHandlers = {
    onPointerEnter: (event) => {
      event.stopPropagation()
      onHover()
    },
    onPointerMove: (event) => { event.stopPropagation() },
    onPointerDown: (event) => { event.stopPropagation() },
  } satisfies React.ComponentProps<typeof UiButton>
  return (
    <UiTooltip delayMs={TIMELINE_TOOLTIP_DELAY_MS}>
      <TooltipTrigger asChild>
        <UiButton variant="outline" size="icon-sm"
          type="button"
          className="box-border absolute top-0 bottom-0 left-0 z-[5] flex w-7 appearance-none items-center justify-start pl-[3px] leading-none opacity-[0.72] [background:linear-gradient(to_right,var(--popover)_0,var(--popover)_38%,transparent_100%)] [@media(hover:hover)]:hover:opacity-100 aria-disabled:cursor-default"
          data-earlier-history
          data-loading={loading || undefined}
          aria-label={loading ? t('history.loadingEarlierAria') : t('history.loadEarlier')}
          aria-disabled={loading || onLoad === undefined}
          onClick={onLoad}
          {...loadingEarlierAriaHandlers}
        >
          …
        </UiButton>
      </TooltipTrigger>
      <TooltipContent side="right" portal={false}>{loading ? t('history.loadingEarlier') : t('history.clickToLoadEarlier')}</TooltipContent>
    </UiTooltip>
  )
}

/** One projected ledger span, whose tooltip text is built only while the bubble is shown. */
function TimelineSpanBar({ span, detail, t, style, timing, equalDuration, current, hovered, searchMatch, selected }: {
  readonly span: TrajectoryTimelineSpan
  readonly detail: TimelineRecordDetail | undefined
  readonly t: TrajectoryTranslate
  readonly style: CSSProperties
  readonly timing: number | null
  readonly equalDuration: true | undefined
  readonly current: true | undefined
  readonly hovered: true | undefined
  readonly searchMatch: 'true' | 'false' | undefined
  readonly selected: 'true' | 'false' | undefined
}) {
  const label = useCallback((): string => timelineTooltipLabel(span.kind, detail, t), [detail, span.kind, t])
  return (
    <UiTooltip delayMs={TIMELINE_TOOLTIP_DELAY_MS}>
      <TooltipTrigger asChild>
        <span
          aria-hidden="true"
          className={SPAN_CLASS}
          data-timeline-span={span.kind}
          data-timeline-record-index={span.index}
          data-assistant-timing={timing === null ? undefined : 'true'}
          data-error={span.isError || undefined}
          data-equal-duration={equalDuration}
          data-current={current}
          data-hovered={hovered}
          data-search-match={searchMatch}
          data-selected={selected}
          style={style}
        />
      </TooltipTrigger>
      <TooltipContent side="bottom" portal={false}>{label}</TooltipContent>
    </UiTooltip>
  )
}

/** Overview renderer with drag ranges, click-sized focus, and Escape reset. */
export const TrajectoryTimeline = memo(function TrajectoryTimeline({
  t,
  turns,
  mode,
  range,
  hasEarlierRecords = false,
  onLoadEarlier,
  selectedIndex = null,
  searchMatchIndexes = null,
  onRangeChange,
  onRecordSelect,
  onRecordFocus,
}: TrajectoryTimelineProps) {
  const model = useMemo(() => deriveTrajectoryTimeline(turns, mode), [mode, turns])
  const detailByIndex = useMemo(
    () => new Map(turns.flatMap(turn =>
      turn.groups.flatMap(group =>
        group.cells.map(cell => [cell.index, timelineRecordDetail(cell)] as const),
      ),
    )),
    [turns],
  )
  const dragRef = useRef<{
    pointerId: number
    anchorTime: number
    anchorClientX: number
    recordIndex: number | null
  } | null>(null)
  const panRef = useRef<PanGesture | null>(null)
  const rootRef = useRef<HTMLElement | null>(null)
  const trackRef = useRef<HTMLDivElement | null>(null)
  const [draft, setDraft] = useState<TrajectoryTimeRange | null>(null)
  const [hover, setHover] = useState<HoverPoint | null>(null)
  const [loadingEarlier, setLoadingEarlier] = useState(false)
  const [panning, setPanning] = useState(false)
  const [viewport, setViewport] = useState<TrajectoryTimeRange | null>(null)
  const [animateViewport, setAnimateViewport] = useState(false)
  useEffect(() => {
    if (
      model !== null
      && range !== null
      && (range.end < model.start || range.start > model.end)
    ) {
      onRangeChange(null)
    }
  }, [model, onRangeChange, range])
  useEffect(() => {
    if (model === null) return
    setAnimateViewport(false)
    setViewport(current =>
      current !== null && (current.end < model.start || current.start > model.end)
        ? null
        : current)
  }, [model])
  useEffect(() => {
    if (model === null || selectedIndex === null) return
    const selectedSpan = model.spans.find(span => span.index === selectedIndex)
    if (selectedSpan === undefined) return
    setAnimateViewport(true)
    setViewport((current) => {
      if (current === null) return current
      if (
        selectedSpan.end > current.start
        && selectedSpan.start < current.end
      ) return current
      const duration = Math.max(1, current.end - current.start)
      const desiredStart = selectedSpan.end <= current.start
        ? selectedSpan.start
        : selectedSpan.end - duration
      const nextStart = Math.min(
        Math.max(desiredStart, model.start),
        Math.max(model.start, model.end - duration),
      )
      if (nextStart === current.start) return current
      return { start: nextStart, end: nextStart + duration }
    })
  }, [model, selectedIndex])
  const fullDuration = Math.max(1, (model?.end ?? 0) - (model?.start ?? 0))
  const viewportDuration = Math.min(
    fullDuration,
    Math.max(1, (viewport?.end ?? 0) - (viewport?.start ?? 0)),
  )
  const viewportStart = model === null || viewport === null
    ? model?.start ?? 0
    : Math.min(
      Math.max(viewport.start, model.start),
      model.end - viewportDuration,
    )
  const domainDuration = viewport === null ? fullDuration : viewportDuration
  const domainStart = viewport === null ? model?.start ?? 0 : viewportStart
  const showsEarlierBoundary = hasEarlierRecords
    && model !== null
    && domainStart === model.start
  const startLoadEarlier = useCallback((): void => {
    setLoadingEarlier(true)
    void onLoadEarlier?.().finally(() => { setLoadingEarlier(false) })
  }, [onLoadEarlier])
  const loadEarlier = onLoadEarlier === undefined || loadingEarlier ? undefined : startLoadEarlier
  const projectedDomainStyle = model === null
    ? undefined
    : {
      '--trajectory-domain-left':
        `${-(domainStart - model.start) / domainDuration * 100}%`,
      '--trajectory-domain-width': `${fullDuration / domainDuration * 100}%`,
    } as CSSProperties
  const committed = model === null || range === null
    ? null
    : rangeFraction(range, domainStart, domainDuration, model.start, model.end)
  const draftFraction = model === null || draft === null
    ? null
    : rangeFraction(draft, domainStart, domainDuration, model.start, model.end)
  const visibleRange = draftFraction ?? committed
  const activeRange = draft ?? range
  useEffect(() => {
    const root = rootRef.current
    if (root === null) return
    const onWheel = (event: globalThis.WheelEvent): void => {
      event.preventDefault()
      const track = trackRef.current
      if (track === null || model === null) return
      setAnimateViewport(false)
      const rect = track.getBoundingClientRect()
      const anchorFraction =
        clampFraction((event.clientX - rect.left) / Math.max(1, rect.width))
      const nextDuration = Math.min(
        fullDuration,
        Math.max(
          Math.min(mode === 'sequence' ? MINIMUM_ZOOM_OPERATIONS : 20, fullDuration),
          domainDuration * Math.exp(event.deltaY * 0.0015),
        ),
      )
      if (nextDuration >= fullDuration * 0.999) {
        setViewport(null)
        return
      }
      const anchorTime = domainStart + anchorFraction * domainDuration
      const nextStart = Math.min(
        Math.max(anchorTime - anchorFraction * nextDuration, model.start),
        model.end - nextDuration,
      )
      setViewport({ start: nextStart, end: nextStart + nextDuration })
    }
    root.addEventListener('wheel', onWheel, { passive: false })
    return () => { root.removeEventListener('wheel', onWheel) }
  }, [domainDuration, domainStart, fullDuration, mode, model])

  const handleBoundaryHover = useCallback(() => { setHover(null) }, [])

  if (model === null) {
    return (
      <section ref={rootRef} className={ROOT_CLASS} aria-label={t('timeline.aria')}>
        <div className={PLOT_CLASS}>
          <LaneLabels t={t} />
          <div className={TRACK_CLASS}>
            <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-sm font-normal font-sans text-muted-foreground">{t('timeline.noTimingData')}</span>
            {hasEarlierRecords && (
              <EarlierHistoryBoundary
                loading={loadingEarlier}
                onHover={handleBoundaryHover}
                onLoad={loadEarlier}
                t={t}
              />
            )}
          </div>
        </div>
      </section>
    )
  }

  const minimumSelectionDuration = Math.min(
    domainDuration,
    fullDuration / model.spans.length,
  )

  const fractionAt = (event: PointerEvent<HTMLDivElement>): number => {
    const rect = event.currentTarget.getBoundingClientRect()
    return clampFraction((event.clientX - rect.left) / Math.max(1, rect.width))
  }

  const recordIndexAt = (event: PointerEvent<HTMLDivElement>): number | null => {
    const value = (event.target as Partial<Element>).closest?.<HTMLElement>('[data-timeline-record-index]')
      ?.dataset.timelineRecordIndex
    if (value === undefined) return null
    const index = Number(value)
    return Number.isFinite(index) ? index : null
  }

  const commit = (nextRange: TrajectoryTimeRange) => {
    onRangeChange(nextRange)
  }

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button === 2) {
      panRef.current = {
        anchorClientX: event.clientX,
        anchorStart: domainStart,
        moved: false,
        pannable: viewport !== null,
        pointerId: event.pointerId,
      }
      if (viewport !== null) setAnimateViewport(false)
      setPanning(true)
      if (typeof event.currentTarget.setPointerCapture === 'function') {
        event.currentTarget.setPointerCapture(event.pointerId)
      }
      return
    }
    if (event.button !== 0) return
    const anchor = fractionAt(event)
    const anchorTime = domainStart + anchor * domainDuration
    const recordIndex = recordIndexAt(event)
    setHover({ fraction: anchor, recordIndex })
    dragRef.current = {
      pointerId: event.pointerId,
      anchorTime,
      anchorClientX: event.clientX,
      recordIndex,
    }
    if (typeof event.currentTarget.setPointerCapture === 'function') {
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    setDraft({ start: anchorTime, end: anchorTime })
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const fraction = fractionAt(event)
    setHover({ fraction, recordIndex: recordIndexAt(event) })
    const pan = panRef.current
    if (pan !== null && pan.pointerId === event.pointerId) {
      if (Math.abs(event.clientX - pan.anchorClientX) >= MINIMUM_DRAG_PX) {
        pan.moved = true
      }
      if (!pan.pannable) return
      const delta = (event.clientX - pan.anchorClientX) / Math.max(1, rect.width)
      const nextStart = Math.min(
        Math.max(pan.anchorStart - delta * domainDuration, model.start),
        model.end - domainDuration,
      )
      setViewport({ start: nextStart, end: nextStart + domainDuration })
      return
    }
    const drag = dragRef.current
    if (drag === null || drag.pointerId !== event.pointerId) return
    let nextDomainStart = domainStart
    if (viewport !== null) {
      const localX = event.clientX - rect.left
      const edgeWidth = Math.min(
        MAXIMUM_EDGE_PAN_PX,
        Math.max(1, rect.width * EDGE_PAN_ZONE_FRACTION),
      )
      const direction = localX < edgeWidth
        ? -1
        : localX > rect.width - edgeWidth ? 1 : 0
      if (direction !== 0) {
        const edgeDistance = direction < 0
          ? edgeWidth - localX
          : localX - (rect.width - edgeWidth)
        const strength = clampFraction(edgeDistance / edgeWidth)
        const desiredStart = domainStart
          + direction * domainDuration * EDGE_PAN_STEP_FRACTION
          * Math.max(0.2, strength)
        nextDomainStart = Math.min(
          Math.max(desiredStart, model.start),
          model.end - domainDuration,
        )
        if (nextDomainStart !== domainStart) {
          setAnimateViewport(false)
          setViewport({
            start: nextDomainStart,
            end: nextDomainStart + domainDuration,
          })
        }
      }
    }
    const pointTime = nextDomainStart + fraction * domainDuration
    setDraft(orderedRange(drag.anchorTime, pointTime))
  }

  const onPointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    const pan = panRef.current
    if (pan !== null && pan.pointerId === event.pointerId) {
      const moved = pan.moved
        || Math.abs(event.clientX - pan.anchorClientX) >= MINIMUM_DRAG_PX
      panRef.current = null
      setPanning(false)
      if (!moved) onRangeChange(null)
      return
    }
    const drag = dragRef.current
    if (drag === null || drag.pointerId !== event.pointerId) return
    const pointFraction = fractionAt(event)
    const pointTime = domainStart + pointFraction * domainDuration
    const selected = orderedRange(drag.anchorTime, pointTime)
    setHover({ fraction: pointFraction, recordIndex: recordIndexAt(event) })
    dragRef.current = null
    setDraft(null)
    const click = Math.abs(event.clientX - drag.anchorClientX) < MINIMUM_DRAG_PX
    const clickedSpan = click && drag.recordIndex !== null
      ? model.spans.find(span => span.index === drag.recordIndex)
      : undefined
    if (clickedSpan !== undefined) {
      onRangeChange(null)
      onRecordSelect?.(clickedSpan.index)
      return
    }
    const committedRange = selected.end - selected.start < minimumSelectionDuration
      ? centeredRange(
        click ? selected.start : (selected.start + selected.end) / 2,
        minimumSelectionDuration,
        model.start,
        model.end,
      )
      : selected
    commit(committedRange)
    if (click) {
      const timelinePoint = selected.start
      const nearest = model.spans.reduce((candidate, span) => {
        const candidateDistance = timelinePoint < candidate.start
          ? candidate.start - timelinePoint
          : timelinePoint > candidate.end ? timelinePoint - candidate.end : 0
        const spanDistance = timelinePoint < span.start
          ? span.start - timelinePoint
          : timelinePoint > span.end ? timelinePoint - span.end : 0
        return spanDistance < candidateDistance ? span : candidate
      })
      onRecordFocus?.(nearest.index)
    }
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape' || range === null) return
    event.preventDefault()
    onRangeChange(null)
  }

  const onPointerCancel = () => {
    dragRef.current = null
    panRef.current = null
    setDraft(null)
    setHover(null)
    setPanning(false)
  }

  return (
    <section ref={rootRef} className={ROOT_CLASS} aria-label={t('timeline.aria')}>
      <div className={PLOT_CLASS}>
        <LaneLabels t={t} />
        <div
          ref={trackRef}
          className={TRACK_CLASS}
          data-panning={panning || undefined}
          aria-label={t('timeline.overviewAria')}
          tabIndex={0}
          onKeyDown={onKeyDown}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerCancel}
          onPointerLeave={() => {
            if (dragRef.current === null && panRef.current === null) setHover(null)
          }}
          onDoubleClick={(event) => {
            event.preventDefault()
            onRangeChange(null)
          }}
          onContextMenu={(event) => {
            event.preventDefault()
          }}
        >
          {showsEarlierBoundary && (
            <EarlierHistoryBoundary
              loading={loadingEarlier}
              onHover={handleBoundaryHover}
              onLoad={loadEarlier}
              t={t}
            />
          )}
          {hover !== null && hover.recordIndex === null && draft === null && (
            <div
              className="pointer-events-none absolute top-0 bottom-0 left-[clamp(0px,calc(var(--trajectory-hover-left)-1px),calc(100%-2px))] z-[4] w-0.5 bg-primary"
              data-timeline-hover-line
              aria-hidden="true"
              style={{
                '--trajectory-hover-left': `${hover.fraction * 100}%`,
              } as CSSProperties}
            />
          )}
          {visibleRange !== null && (
            <>
              <div
                className="pointer-events-none absolute top-0 bottom-0 left-[var(--trajectory-selection-left)] z-[1] w-[var(--trajectory-selection-width)] min-w-px bg-[color-mix(in_srgb,var(--primary)_12%,transparent)] shadow-[-100vw_0_0_100vw_color-mix(in_srgb,var(--background)_58%,transparent),100vw_0_0_100vw_color-mix(in_srgb,var(--background)_58%,transparent)] data-[dragging=true]:bg-[color-mix(in_srgb,var(--primary)_18%,transparent)]"
                data-dragging={draft === null ? undefined : 'true'}
                aria-hidden="true"
                style={{
                  '--trajectory-selection-left': `${visibleRange.start * 100}%`,
                  '--trajectory-selection-width': `${(visibleRange.end - visibleRange.start) * 100}%`,
                } as CSSProperties}
              />
              <div
                className="pointer-events-none absolute top-0 bottom-0 left-[var(--trajectory-selection-left)] z-[4] w-[var(--trajectory-selection-width)] min-w-px before:content-[''] before:absolute before:top-0 before:bottom-0 before:left-0 before:w-[3px] before:bg-primary after:content-[''] after:absolute after:top-0 after:right-0 after:bottom-0 after:w-[3px] after:bg-primary data-[dragging=true]:before:w-0.5 data-[dragging=true]:after:w-0.5"
                data-dragging={draft === null ? undefined : 'true'}
                aria-hidden="true"
                style={{
                  '--trajectory-selection-left': `${visibleRange.start * 100}%`,
                  '--trajectory-selection-width': `${(visibleRange.end - visibleRange.start) * 100}%`,
                } as CSSProperties}
              />
            </>
          )}
          <div
            className="pointer-events-none absolute top-0 bottom-0 left-[var(--trajectory-domain-left)] z-[3] w-[var(--trajectory-domain-width)] motion-safe:data-[animate-viewport=true]:transition-[left] motion-safe:data-[animate-viewport=true]:duration-180 motion-safe:data-[animate-viewport=true]:ease-out"
            data-animate-viewport={animateViewport || undefined}
            aria-hidden="true"
            style={projectedDomainStyle}
          >
            {model.turnBoundaries
              .filter(boundary =>
                boundary.time > model.start
                && boundary.time >= domainStart
                && boundary.time <= domainStart + domainDuration)
              .map(boundary => (
                <span
                  className="absolute top-0 bottom-0 left-[var(--trajectory-turn-left)] w-px bg-border"
                  data-turn={boundary.turn}
                  key={boundary.turn}
                  style={{
                    '--trajectory-turn-left':
                      `${(boundary.time - model.start) / fullDuration * 100}%`,
                  } as CSSProperties}
                />
              ))}
          </div>
          <div
            className="absolute top-[7px] bottom-[7px] left-[var(--trajectory-domain-left)] z-[2] w-[var(--trajectory-domain-width)] motion-safe:data-[animate-viewport=true]:transition-[left] motion-safe:data-[animate-viewport=true]:duration-180 motion-safe:data-[animate-viewport=true]:ease-out"
            data-animate-viewport={animateViewport || undefined}
            data-timeline-domain
            style={projectedDomainStyle}
          >
            {model.spans
              .filter(span =>
                span.index === selectedIndex
                || (span.end >= domainStart && span.start <= domainStart + domainDuration))
              .map((span) => {
                const left = (span.start - model.start) / fullDuration
                const width = (span.end - span.start) / fullDuration
                const widthPercent = width * 100
                const detail = detailByIndex.get(span.index)
                const ttftMs = detail?.ttftMs
                const decodingMs = detail?.decodingMs
                const ttftFraction = ttftMs === undefined
                  || decodingMs === undefined
                  || ttftMs + decodingMs <= 0
                  ? null
                  : ttftMs / (ttftMs + decodingMs)
                return (
                  <TimelineSpanBar
                    key={span.index}
                    span={span}
                    detail={detail}
                    t={t}
                    style={{
                      '--trajectory-span-left': `${left * 100}%`,
                      '--trajectory-span-width': `${widthPercent}%`,
                      '--trajectory-span-gap': `min(${widthPercent * 0.08}%, 1px)`,
                      '--trajectory-span-lane': span.lane,
                      ...(ttftFraction === null
                        ? {}
                        : { '--trajectory-assistant-ttft': `${ttftFraction * 100}%` }),
                    } as CSSProperties}
                    timing={ttftFraction}
                    equalDuration={mode === 'time' || undefined}
                    current={span.index === selectedIndex || undefined}
                    hovered={hover?.recordIndex === span.index || undefined}
                    searchMatch={searchMatchIndexes === null
                      ? undefined
                      : searchMatchIndexes.has(span.index) ? 'true' : 'false'}
                    selected={activeRange === null
                      ? undefined
                      : span.start <= activeRange.end && span.end >= activeRange.start
                        ? 'true'
                        : 'false'}
                  />
                )
              })}
          </div>
        </div>
      </div>
    </section>
  )
})
