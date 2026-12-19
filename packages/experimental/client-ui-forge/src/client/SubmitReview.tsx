/** Centered review submission with a summary, decision, and pending-comment count, and the discarding of a pending review. */

import { useCallback, useId, useState, useSyncExternalStore, type ReactNode } from 'react'
import clsx from 'clsx'
import { DialogContent, Dialog, DialogFooter, DialogHeader, DialogTitle, RadioGroup, RadioGroupItem, UiLabel, UiTextarea, UiButton } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ForgePendingReview, ForgeReviewEvent } from '@deepseek-ai/dsh-experimental-forge/types'
import type { ReviewQueue } from './review-queue.ts'
import type { NS } from './locales.ts'
import css from './SubmitReview.styles.ts'
import reviewCss from './ReviewComposer.styles.ts'

/**
 * Submit a review independently of the diff scroll position; comments remain at their code locations. With a pending
 * review on the code host, the review holds its comments, and comment drafts kept in the browser must leave first.
 * @param props - durable queue, current head, the pending review, submission outcome, and modal actions.
 * @returns a portalled modal with keyboard focus ownership.
 */
export function SubmitReview({
  queue, url, headSha, pending, events, busy, error, submit, discard, close, check, reconcile, t,
}: PropsLocale<typeof NS> & {
  readonly queue: ReviewQueue
  readonly url: string
  readonly headSha: string
  /** The signed-in user's pending review on the code host, or null without one. */
  readonly pending: ForgePendingReview | null
  /** Decisions the code host lets the signed-in user record, or null before the review threads are read, which offers all. */
  readonly events: readonly ForgeReviewEvent[] | null
  readonly busy: boolean
  readonly error: string | null
  readonly submit: () => void
  /** Discard the pending review, or undefined without one. */
  readonly discard: (() => void) | undefined
  readonly close: () => void
  readonly check: () => void
  readonly reconcile: () => void
}): ReactNode {
  const state = useSyncExternalStore(queue.subscribe, queue.getSnapshot)
  const [confirming, setConfirming] = useState(false)
  const name = useId()
  const selectDecision = useCallback((value: string) => {
    if (value === 'comment' || value === 'approve' || value === 'request-changes') queue.summarize(state.body, value)
  }, [queue, state.body])
  const summaryHint = `${name}-summary-hint`
  const requiresSummary = state.event === 'request-changes'
  const locked = busy || state.uncertain !== null
  const allowed = (event: ForgeReviewEvent): boolean => events === null || events.includes(event)
  // A decision kept from another change request stays chosen until the reader picks an allowed one.
  const refused = !allowed(state.event)
  // The host allows only comments, as GitHub does for the author of a pull request.
  const commentOnly = events !== null && events.length === 1 && events[0] === 'comment'
  const count = pending?.comments ?? state.comments.length
  // Drafts kept in the browser join only a review published without a pending one on the code host.
  const blocked = pending !== null && state.comments.length > 0
  const stale = pending === null
    && state.comments.some(item => item.source.kind !== 'change' || item.source.url !== url || item.source.headSha !== headSha)
  const empty = (pending === null && state.comments.some(item => item.comment.body.trim() === ''))
    || (requiresSummary && state.body.trim() === '')
    || (state.event === 'comment' && state.body.trim() === '' && count === 0)
  const notice = state.error !== null ? t(state.error === 'load' ? 'review.loadFailed' : 'review.saveFailed')
    : blocked ? t('review.browserDrafts', { count: state.comments.length }) : stale ? t('review.stale') : error
  const startDiscard = useCallback((): void => { setConfirming(true) }, [])
  const cancelDiscard = useCallback((): void => { setConfirming(false) }, [])
  const handleSummaryChange = useCallback<NonNullable<React.ComponentProps<typeof UiTextarea>['onChange']>>((event) => { queue.summarize(event.target.value, state.event) }, [queue, state])
  return <Dialog open onOpenChange={close}>
    <DialogContent aria-label={t('review.submit')} aria-describedby={undefined} closeLabel={t('review.close')} className={'flex max-h-[calc(100dvh-48px)] flex-col overflow-hidden ' + (clsx(css.modal))}>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
        <DialogHeader className="pr-6">
          <DialogTitle>{t('review.submit')}</DialogTitle>
        </DialogHeader>
        <div className={clsx(css.content)}>
          <div className={css.form}>
            <div className={css.count}>{t('review.drafts', { count })}</div>
            {discard !== undefined && confirming && <div className={css.confirm} role="group" aria-label={t('review.discard')}>
              <span className={css.confirmText}>{t('review.discardConfirm', { count })}</span>
              <UiButton type="button" variant="outline" size="sm" disabled={busy} onClick={cancelDiscard}>{t('review.cancel')}</UiButton>
              <UiButton type="button" size="sm" disabled={busy} onClick={discard}>{t(busy ? 'review.discarding' : 'review.discard')}</UiButton>
            </div>}
            <div className={css.summary}>
              <UiTextarea data-modal-autofocus className={clsx(reviewCss.input, css.input)} rows={4} disabled={locked} value={state.body}
                aria-label={t('review.summary')} placeholder={t('review.summary')} required={requiresSummary}
                aria-describedby={requiresSummary ? summaryHint : undefined}
                onChange={handleSummaryChange} />
              <div id={summaryHint} className={css.hint} role="status">{requiresSummary ? t('review.summaryRequired') : ''}</div>
            </div>
            <RadioGroup name={name} className={css.decisions} value={state.event} onValueChange={selectDecision}>
              {(['comment', 'approve', 'request-changes'] as const).map(value => <UiLabel key={value}>
                <RadioGroupItem value={value} disabled={locked || !allowed(value)} />
                {t(value === 'comment' ? 'review.commentOnly' : value === 'approve' ? 'review.approve' : 'review.requestChanges')}
              </UiLabel>)}
            </RadioGroup>
            {commentOnly && <div className={css.hint}>{t('review.decisionsLimited')}</div>}
            {notice !== null && <div className={css.error} role="alert">{notice}</div>}
            {state.uncertain !== null && !busy && <div className={css.reconcile}>
              <UiButton type="button" variant="outline" size="sm" onClick={check}>{t('review.recheck')}</UiButton>
              <UiButton type="button" variant="outline" size="sm" onClick={reconcile}>{t('review.confirmRetry')}</UiButton>
            </div>}
          </div>
        </div>
      </div>
      <DialogFooter>
        {discard !== undefined && <UiButton type="button" variant="outline" className={clsx(css.discard)} disabled={locked || confirming}
          onClick={startDiscard}>{t('review.discard')}</UiButton>}
        <UiButton type="button" variant="outline" onClick={close}>{t('review.cancel')}</UiButton>
        <UiButton type="button" disabled={locked || confirming || blocked || stale || empty || refused || state.error !== null} onClick={submit}>
          {t(busy && !confirming ? 'review.submitting' : 'review.submit')}
        </UiButton>
      </DialogFooter>
    </DialogContent>
  </Dialog>
}
