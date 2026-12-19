/**
 * Per-message feedback controls: the Like/Dislike pair inside the assistant
 * message's IconActions row, between copy and branch. Either rating opens the
 * Session's feedback dialog, whose submission records that judgment with its
 * category and text. Clicking the recorded rating retracts it. A recorded rating
 * shows the filled glyph so the signal survives a pointer leaving the row.
 * @module @deepseek-ai/dsh-client-ui-message-feedback/client/MessageFeedbackActions
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  TooltipContent, TooltipTrigger, UiTooltip, UiButton, IconDislikeFillRegular, IconDislikeOutlineRegular,
  IconLikeFillRegular, IconLikeOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { MessageFeedbackRating } from '@deepseek-ai/dsh-message-feedback/types'
import type { MessageFeedbackActionFailure } from './controller.ts'
import type { MessageFeedbackActionProps } from './slots.ts'

const ACTION_BTN = 'inline-flex size-7 items-center justify-center p-0 duration-150 disabled:cursor-not-allowed disabled:opacity-45 data-[active]:bg-accent data-[active]:text-foreground '

/**
 * One message's feedback controls, rendered only while the current Peer may
 * record message feedback in this Session.
 * @param props - the owner's message identity, the injected verbs, the
 * shared feedback hook, and the Session access Hook.
 * @returns the rating buttons with any failure notice beside them, or nothing without access.
 */
export function MessageFeedbackActions(props: MessageFeedbackActionProps) {
  return props.useAccess('messageFeedback/put') ? <FeedbackRatingButtons {...props} /> : null
}

function FeedbackRatingButtons({
  messageId, ensure, current, retract, openDialog, useFeedback, t,
}: MessageFeedbackActionProps) {
  const item = useFeedback(view => view.items.get(messageId))
  const rating = item?.rating
  const [pending, setPending] = useState(false)
  // A rating or load failure surfaces beside the rating buttons.
  const [failure, setFailure] = useState<string | null>(null)
  // The controls mount for every settled message in the transcript, so the
  // Session's feedback is read once on first hover/focus rather than on mount.
  const seeded = useRef(false)
  const seed = useCallback(() => {
    if (seeded.current) return
    seeded.current = true
    void ensure()
  }, [ensure])

  const alive = useRef(true)
  useEffect(() => () => { alive.current = false }, [])

  const errorCopy = useCallback((result: MessageFeedbackActionFailure) => {
    return result.error.code === 'version-conflict' ? t('error.conflict') : t('error.generic')
  }, [t])

  // A recorded rating retracts on click; either unrecorded rating opens the
  // dialog and records only after submission. The decision waits for the
  // seeding read, so a click on a cold row still sees the stored judgment.
  const choose = useCallback((nextRating: MessageFeedbackRating) => {
    setPending(true)
    setFailure(null)
    void ensure().then((loaded) => {
      if (!alive.current) return
      if (!loaded.ok || current(messageId)?.rating !== nextRating) {
        setPending(false)
        openDialog(messageId, nextRating)
        return
      }
      void retract(messageId, nextRating).then((result) => {
        if (!alive.current) return
        setPending(false)
        if (!result.ok) setFailure(errorCopy(result))
      })
    })
  }, [current, ensure, errorCopy, messageId, openDialog, retract])

  const onLike = useCallback(() => { choose('positive') }, [choose])
  const onDislike = useCallback(() => { choose('negative') }, [choose])

  const likeLabel = rating === 'positive' ? t('action.likeActive') : t('action.like')
  const dislikeLabel = rating === 'negative' ? t('action.dislikeActive') : t('action.dislike')

  return (
    <>
      <UiTooltip>
        <TooltipTrigger asChild>
          <UiButton variant="ghost" size="icon-sm"
            type="button"
            className={ACTION_BTN}
            aria-label={likeLabel}
            aria-pressed={rating === 'positive'}
            data-active={rating === 'positive' || undefined}
            disabled={pending}
            onFocus={seed}
            onPointerEnter={seed}
            onClick={onLike}
          >
            {rating === 'positive' ? <IconLikeFillRegular /> : <IconLikeOutlineRegular />}
          </UiButton>
        </TooltipTrigger>
        <TooltipContent side="bottom" portal={false}>{likeLabel}</TooltipContent>
      </UiTooltip>
      <UiTooltip>
        <TooltipTrigger asChild>
          <UiButton variant="ghost" size="icon-sm"
            type="button"
            className={ACTION_BTN}
            aria-label={dislikeLabel}
            aria-pressed={rating === 'negative'}
            data-active={rating === 'negative' || undefined}
            disabled={pending}
            onFocus={seed}
            onPointerEnter={seed}
            onClick={onDislike}
          >
            {rating === 'negative' ? <IconDislikeFillRegular /> : <IconDislikeOutlineRegular />}
          </UiButton>
        </TooltipTrigger>
        <TooltipContent side="bottom" portal={false}>{dislikeLabel}</TooltipContent>
      </UiTooltip>
      {failure !== null && <span className="ml-1 text-xs text-destructive" role="status">{failure}</span>}
    </>
  )
}
