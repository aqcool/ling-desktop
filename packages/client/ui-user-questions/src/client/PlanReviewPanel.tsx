import { useCallback, useMemo, useState } from 'react'
import { UiButton, extractMarkdownPlainText, IconEditOutlineRegular, StateDot } from '@deepseek-ai/dsh-client-ui-components/client'
import type { PendingQuestion, PlanReview, QuestionComposerProps } from './contract/slots.ts'

/** The panel's own props: the question domain face, the narrowed review, and the locale seat. */
export type PlanReviewPanelProps =
  { pending: PendingQuestion; review: PlanReview } & Pick<QuestionComposerProps, 't' | 'renderSlot'>

/**
 * Optional-prop spread for a decision button's tooltip: `title` is optional on
 * the DOM props, and exactOptionalPropertyTypes rejects an explicit undefined.
 *
 * @param description - the asker's option description, when it carries one.
 * @returns The `title` prop to spread, or nothing.
 */
function tooltip(description: string | undefined): { title?: string } {
  return description === undefined ? {} : { title: description }
}

/**
 * Render plan review controls; the submitted document opens in the sidebar.
 *
 * @param props - the question domain face, the narrowed plan review, and `t`.
 * @returns The plan-review takeover for this request.
 */
export function PlanReviewPanel({ pending, review, t, renderSlot }: PlanReviewPanelProps) {
  // Foreground decisions wait for the resolved frame; accepted Remote decisions
  // hide the panel. A failed send re-enables the buttons and shows the error.
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const settle = useCallback((send: () => Promise<void>, remote = false): void => {
    setBusy(true)
    setError(null)
    void send()
      .then(() => {
        if (!remote) return
        setBusy(false)
        void pending.dismiss().catch(() => { setError(t('status.sent')) })
      })
      .catch((cause: unknown) => {
        setBusy(false)
        setError(cause instanceof Error ? cause.message : String(cause))
      })
  }, [pending, t])
  const decide = useCallback((label: string): void => {
    settle(() => pending.answer({ answers: [{ id: review.id, selected: [label] }] }), pending.snapshot().channel === 'rpc')
  }, [pending, review.id, settle])
  const onDiscuss = useCallback((): void => { settle(() => pending.dismiss()) }, [pending, settle])
  const onApprove = useCallback((): void => { decide(review.approve.label) }, [decide, review.approve.label])
  const summary = useMemo(() => {
    const title = extractMarkdownPlainText(review.plan, { mode: 'first-line' })
    const description = extractMarkdownPlainText(review.plan, { mode: 'first-paragraph' })
    return { title, description: description === title ? '' : description }
  }, [review.plan])

  return (
    <div className="mx-auto w-full max-w-[var(--dsh-chat-max-width,760px)] px-4 py-2" data-plan-review-key={pending.key}>
      <section className="rounded-lg bg-muted p-1.5" aria-label={review.question} aria-busy={busy}>
        <div className="flex items-center gap-2 px-2.5 pt-1 pb-2 text-xs text-muted-foreground">
          <StateDot state={busy ? 'ongoing' : 'warning'} />
          <span>{t('plan.header')}</span>
          <div className="ml-auto flex items-center gap-1.5">
            {renderSlot('conversation.plan-review.actions', { review, requestKey: pending.key })}
          </div>
        </div>
        <div className="rounded-lg border bg-card p-3.5 shadow-sm">
          <div className="flex flex-col gap-1">
            <h3 className="m-0 text-sm font-medium text-foreground">{summary.title}</h3>
            {summary.description !== '' && <p className="m-0 text-xs leading-relaxed text-muted-foreground">{summary.description}</p>}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <div className="min-w-0 flex-1 text-xs text-destructive" role="status">{error}</div>
            <div className="ml-auto flex items-center gap-1.5">
              <UiButton type="button" variant="outline" size="sm"
                disabled={busy} onClick={onDiscuss}><IconEditOutlineRegular size={14} />
                {t('plan.discuss')}
              </UiButton>
              <UiButton type="button" size="sm"  {...tooltip(review.approve.description)}
                disabled={busy} onClick={onApprove}>
                {t('plan.approve')}
              </UiButton>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
