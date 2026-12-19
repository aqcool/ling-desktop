/** Persistent transcript cards and pending-review sidebar navigation. */
import { useCallback, useEffect } from 'react'
import { UiButton, FileTypeIcon, IconChevronRightOutlineRegular } from '@deepseek-ai/dsh-client-ui-components/client'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { SubmittedPlan } from './plan.ts'
import type {} from './plan-definition.ts'
import type { HostObservable, InjectFace, PropsLocale, PropsRuntime, PropsStore } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ToolCallId } from '@deepseek-ai/dsh-llm/types'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type {} from '@deepseek-ai/dsh-client-ui-user-questions/client'
import type { createPlanReviewStore } from './review-store.ts'

/** Session-bound navigation for logged plans. */
export interface PlanOpenInjected {
  /** Open or focus the exact submitted plan. */
  openPlan: (callId: ToolCallId) => void
}

/** Turn-keyed submitted plans and Session-bound navigation. */
export interface PlanCardsInjected extends PlanOpenInjected {
  keyedHooks: {
    /** Resolve only this Turn's submitted plans, in invocation order. */
    plans: (turn: string) => ObservableSnapshot<readonly SubmittedPlan[]>
  }
}

/** Session-bound preview navigation for one pending review. */
export interface PlanReviewOpenInjected {
  /** Open the logged plan, or the request's temporary document when no invocation exists. */
  openReview: (review: PropsRuntime<'conversation.plan-review.actions'>['review'], requestKey: string) => void
  readonly hooks: {
    /** The Session on screen, whose right Sidebar the opens land in; `undefined` while none is. */
    readonly sidebarMounted: HostObservable<SessionId | undefined>
  }
}

function PlanCard({ plan, openPlan, t }: { plan: SubmittedPlan } & PlanOpenInjected & PropsLocale<'plan'>) {
  const onOpen = useCallback(() => { openPlan(plan.callId) }, [openPlan, plan.callId])
  return (
    <UiButton
      type="button"
      variant="outline"
      className="h-auto w-full justify-start gap-3 py-3 text-left"
      data-plan-id={plan.callId}
      aria-label={t('preview.openNamed', { title: plan.title })}
      onClick={onOpen}
    >
      <FileTypeIcon kind="markdown" size={20} />
      <span className="min-w-0 flex-1">
        <span className="block truncate">{plan.title}</span>
        <span className="block text-xs text-muted-foreground">{t('preview.document')}</span>
      </span>
      {t('preview.action')}
      <IconChevronRightOutlineRegular size={14} />
    </UiButton>
  )
}

/** Keep submitted Markdown documents in invocation order. */
export function PlanCards({ turn, usePlans, openPlan, t }: PropsRuntime<'conversation.chat.turnTail'> & InjectFace<PlanCardsInjected> & PropsLocale<'plan'>) {
  const plans = usePlans(String(turn.turn))
  if (plans === undefined || plans.length === 0) return null
  return (
    <div className="mt-2 flex flex-col gap-2" data-plan-artifacts>
      {plans.map(plan => (
        <PlanCard key={plan.callId} plan={plan} openPlan={openPlan} t={t} />
      ))}
    </div>
  )
}

/**
 * Open each pending plan automatically and retain a manual opener without answering it.
 */
export function PlanReviewOpen({ review, requestKey, openReview, useSidebarMounted, t, useStore, actions }: PropsRuntime<'conversation.plan-review.actions'> & InjectFace<PlanReviewOpenInjected> & PropsLocale<'plan'> & PropsStore<ReturnType<typeof createPlanReviewStore>>) {
  const identity = review.callId === undefined ? `review:${requestKey}` : `call:${review.callId}`
  const opened = useStore(state => state.opened[identity] === true)
  const mounted = useSidebarMounted(session => session !== undefined)
  useEffect(() => {
    if (opened || !mounted) return
    openReview(review, requestKey)
    actions.markOpened(identity)
  }, [identity, opened, mounted, openReview, review, requestKey, actions])
  const handleReview = useCallback(() => { openReview(review, requestKey) }, [openReview, review, requestKey])
  return (
    <UiButton variant="ghost" size="sm"
      type="button"
      className="inline-flex items-center gap-1 p-0"
      title={t('preview.open')}
      aria-label={t('preview.open')}
      onClick={handleReview}
    >
      {t('preview.full')}<IconChevronRightOutlineRegular size={14} />
    </UiButton>
  )
}
