/** Lazy saved delivery pages owned by the selected task's mounted records view. */
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { RemoteResult } from '@deepseek-ai/dsh-api-remotes/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import {
  TooltipContent, TooltipTrigger, UiTooltip, UiButton, IconChevronDownOutlineRegular, IconChevronUpOutlineRegular,
  IconClockOutlineRegular, IconInfoOutlineRegular, IconWarningOutlineRegular, StateDot,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ScheduleDeliveryHistoryRequest, ScheduleDeliveryHistoryResult } from '@deepseek-ai/dsh-schedule/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { formatScheduleNextRun } from './schedule-format.ts'
import { detailScroll, emptyGlyph, emptyHeading, emptyState, notice } from './task-styles.ts'

/** Read saved records without opening or activating the original Session. */
export interface DeliveryHistoryInjected {
  /**
   * Read a newest-first page of one task's saved deliveries.
   * @param request - Task, required page size, and optional older-page cursor.
   * @returns Remote success or failure; transport exceptions may reject the promise.
   */
  readonly loadHistory: (request: ScheduleDeliveryHistoryRequest) => Promise<RemoteResult<ScheduleDeliveryHistoryResult>>
}

type Page = Extract<ScheduleDeliveryHistoryResult, { records: unknown }>
type Cursor = ScheduleDeliveryHistoryRequest['before']
type Failure = { key: 'delivery.error' | 'delivery.notFound' | 'delivery.cursorError'; before: Cursor }
type Props = DeliveryHistoryInjected & PropsLocale<'schedule.manager'> & {
  id: ScheduleDeliveryHistoryRequest['id']
  /** Open the Session that accepted one delivery. */
  onOpenSession: (id: SessionId) => void
  /** Display titles of known Sessions, by id. */
  sessionTitles: Readonly<Record<string, string>>
  /** Sessions that a delivery's open button may open. */
  availableSessionIds: readonly string[]
  latestMessageId: Cursor
  /** IANA zone of the task's own wall-clock rule; undefined for a one-shot or interval task. */
  timeZone?: string | undefined
}

/**
 * Render one saved prompt clamped to two lines; the toggle appears only while the clamp hides text.
 * Width changes re-measure a collapsed prompt; an expanded prompt keeps its toggle until collapsed.
 * @param props - Saved prompt text and locale.
 * @returns The prompt paragraph and, when its text exceeds two lines, the expand or collapse toggle.
 */
function SavedPrompt({ prompt, t }: { prompt: string } & PropsLocale<'schedule.manager'>) {
  const ref = useRef<HTMLParagraphElement>(null)
  const id = useId()
  const [expanded, setExpanded] = useState(false)
  const [clamped, setClamped] = useState(false)
  useLayoutEffect(() => {
    if (expanded) return
    const paragraph = ref.current as HTMLParagraphElement
    const measure = () => { setClamped(paragraph.scrollHeight > paragraph.clientHeight) }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(paragraph)
    return () => { observer.disconnect() }
  }, [expanded, prompt])
  const buttonHandlers = { onClick: () => { setExpanded(open => !open) } }
  return <>
    <p ref={ref} id={id} className="m-0 mt-1.5 line-clamp-2 text-sm leading-5.5 wrap-anywhere whitespace-pre-wrap text-muted-foreground data-expanded:line-clamp-none" data-expanded={expanded || undefined}>{prompt}</p>
    {clamped && <UiButton variant="ghost" size="sm" type="button" className="mt-0.5 -ml-1.5 inline-flex items-center gap-0.5 py-px leading-5" aria-expanded={expanded} aria-controls={id}
      {...buttonHandlers}>
      {t(expanded ? 'delivery.collapse' : 'delivery.expand')}
      {expanded ? <IconChevronUpOutlineRegular size={14} /> : <IconChevronDownOutlineRegular size={14} />}
    </UiButton>}
  </>
}

/** One saved delivery, with the action that opens the Session it ran in. */
function DeliveryRow({ record, timeZone, sessionTitles, availableSessionIds, onOpenSession, t }: {
  readonly record: Page['records'][number]
  readonly timeZone: string | undefined
  readonly sessionTitles: Readonly<Record<string, string>>
  readonly availableSessionIds: readonly string[]
  readonly onOpenSession: (id: SessionId) => void
  readonly t: PropsLocale<'schedule.manager'>['t']
}) {
  const open = useCallback((): void => { onOpenSession(record.targetSessionId) }, [onOpenSession, record.targetSessionId])
  return <section className="relative -mx-2 flex items-start gap-3 rounded-lg px-2 py-3.5 text-sm leading-5.5 first-of-type:pt-0
 before:absolute before:top-0 before:left-[15.75px] before:h-3.5 before:w-px before:bg-input first-of-type:before:hidden
 after:absolute after:top-[42px] after:bottom-0 after:left-[15.75px] after:w-px after:bg-input first-of-type:after:top-7 last-of-type:after:hidden" aria-label={t('delivery.label')}>
    <IconClockOutlineRegular className="mt-1.5 flex-none text-muted-foreground" />
    <div className="min-w-0 flex-1 py-0.5">
      <div className="flex items-center gap-2.5">
        <time className="block text-sm leading-5.5 font-medium text-foreground" dateTime={record.scheduledAt}>
          {formatScheduleNextRun(record.scheduledAt, t('time.locale'), timeZone)}
        </time>
        <UiButton type="button" variant="ghost" size="sm" disabled={!availableSessionIds.includes(record.targetSessionId)}
          onClick={open}>{sessionTitles[record.targetSessionId] ?? t('host.openDeliverySession')}</UiButton>
      </div>
      {record.prompt !== undefined && <SavedPrompt prompt={record.prompt} t={t} />}
    </div>
  </section>
}

/** Failure strip shown above records that are already on screen. */
function CompactFailure({ failure, onRetry, t }: {
  readonly failure: Failure
  readonly onRetry: () => void
  readonly t: PropsLocale<'schedule.manager'>['t']
}) {
  return <div className={notice}>
    <p role="alert">{t(failure.key)}</p>
    <UiButton type="button" variant="outline" size="sm" onClick={onRetry}>
      {t(failure.key === 'delivery.cursorError' ? 'delivery.refresh' : 'delivery.retry')}
    </UiButton>
  </div>
}

/** Failure message that centers itself in a panel holding no records. */
function CenteredFailure({ failure, onRetry, t }: {
  readonly failure: Failure
  readonly onRetry: () => void
  readonly t: PropsLocale<'schedule.manager'>['t']
}) {
  return <div className={emptyState}>
    <IconWarningOutlineRegular size={24} className={emptyGlyph} />
    <p role="alert" className={emptyHeading}>{t(failure.key)}</p>
    <UiButton type="button" variant="outline" className="mt-4" onClick={onRetry}>
      {t(failure.key === 'delivery.cursorError' ? 'delivery.refresh' : 'delivery.retry')}
    </UiButton>
  </div>
}

/**
 * Render immutable saved deliveries; the parent keys this view by task.
 * Refreshes supersede pending older pages, and unmount ignores both late outcomes.
 * @param props - Task, latest receipt identity, Remote callback, Session links, task zone, and locale.
 * @returns Saved records and explicit loading, failure, and pagination actions.
 */
export function DeliveryHistory({
  id, latestMessageId, timeZone, loadHistory, onOpenSession, sessionTitles, availableSessionIds, t,
}: Props) {
  const [page, setPage] = useState<Page>()
  const [loading, setLoading] = useState(true)
  const [failure, setFailure] = useState<Failure>()
  const [retentionOpen, setRetentionOpen] = useState(false)
  const retentionId = useId()
  const request = useRef({ epoch: 0, pending: false })
  const load = useCallback(async (before?: Cursor): Promise<void> => {
    if (request.current.pending) return
    request.current.pending = true
    const epoch = ++request.current.epoch
    setLoading(true)
    setFailure(undefined)
    let result: RemoteResult<ScheduleDeliveryHistoryResult>
    try {
      result = await loadHistory({ id, limit: 20, ...(before === undefined ? {} : { before }) })
    } catch (_error: unknown) {
      // Transport exceptions use the same localized retry as Remote failures.
      if (epoch !== request.current.epoch) return
      request.current.pending = false
      setLoading(false)
      setFailure({ key: 'delivery.error', before })
      return
    }
    if (epoch !== request.current.epoch) return
    request.current.pending = false
    setLoading(false)
    if (!result.ok) {
      setFailure({ key: 'delivery.error', before })
    } else if ('code' in result.value) {
      setFailure({ key: result.value.code === 'schedule_not_found' ? 'delivery.notFound' : 'delivery.cursorError', before: undefined })
    } else {
      const next = result.value
      setPage((previous) => {
        if (before === undefined || previous === undefined) return next
        const seen = new Set(previous.records.map(record => record.messageId))
        const records = [...previous.records]
        for (const record of next.records) {
          if (!seen.has(record.messageId)) {
            seen.add(record.messageId)
            records.push(record)
          }
        }
        return { ...next, records }
      })
    }
  }, [id, loadHistory])

  useEffect(() => {
    void load()
    return () => { request.current.epoch++; request.current.pending = false }
  }, [load, latestMessageId])

  const retry = useCallback((): void => {
    /* v8 ignore next -- both retry buttons render only with a failure */
    if (failure === undefined) return
    void load(failure.before)
  }, [failure, load])
  const loadMore = useCallback((): void => {
    /* v8 ignore next -- the button renders only with a next page */
    if (page === undefined) return
    void load(page.nextBefore)
  }, [load, page])
  const hasRecords = page !== undefined && page.records.length > 0
  const retentionHandlers = { onClick: () => { setRetentionOpen(open => !open) } }
  return <div className="flex min-h-0 flex-1 flex-col" aria-busy={loading}>
    <div className={detailScroll}>
      {loading && !hasRecords && <div className={emptyState} role="status" aria-label={t('delivery.loading')}>
        <StateDot state="ongoing" />
      </div>}
      {/* The compact form concerns records already on screen; a failure with
          nothing loaded centers itself in the panel. */}
      {failure !== undefined && (hasRecords
        ? <CompactFailure failure={failure} onRetry={retry} t={t} />
        : <CenteredFailure failure={failure} onRetry={retry} t={t} />)}
      {!loading && failure === undefined && page?.records.length === 0
        && <div className={emptyState} role="status">
          <IconClockOutlineRegular size={24} className={emptyGlyph} />
          <h3 className={emptyHeading}>{t('delivery.empty')}</h3>
        </div>}
      {page?.records.map(record => <DeliveryRow key={record.messageId} record={record} timeZone={timeZone}
        sessionTitles={sessionTitles} availableSessionIds={availableSessionIds} onOpenSession={onOpenSession} t={t} />)}
      {page?.nextBefore !== undefined && failure === undefined && <UiButton type="button" variant="outline" disabled={loading}
        onClick={loadMore}>
        {t('delivery.loadMore')}
      </UiButton>}
    </div>
    {hasRecords && page.earlierRecordsPruned && page.nextBefore === undefined && !loading && failure === undefined
      && <footer data-testid="task-retention" className="flex-none px-(--detail-gutter) pb-4 text-xs leading-5 text-muted-foreground">
        <div className="flex flex-wrap items-center gap-1.5">
          <span>{t('delivery.pruned')}</span>
          <UiTooltip>
            <TooltipTrigger asChild>
              <UiButton variant="ghost" size="icon-xs" type="button" className="inline-flex flex-none items-center justify-center p-[5px]"
                aria-label={t('delivery.retention')} aria-expanded={retentionOpen} aria-controls={retentionId}
                {...retentionHandlers}>
                <IconInfoOutlineRegular size={14} />
              </UiButton>
            </TooltipTrigger>
            <TooltipContent side="top" portal>{t('delivery.retention')}</TooltipContent>
          </UiTooltip>
        </div>
        {retentionOpen && <div id={retentionId} className="mt-3 rounded-lg bg-background px-3.5 py-3 [&_p]:m-0 [&_p+p]:mt-1.5">
          <p>{t('delivery.retentionBounds', { days: page.retention.days, records: page.retention.records })}</p>
          <p>{t('delivery.retentionExplanation')}</p>
        </div>}
      </footer>}
  </div>
}
