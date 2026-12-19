/** Settled question batches rendered with the shared user-message surface. */
import { memo } from 'react'
import type {} from '@deepseek-ai/dsh-client-ui-chat/client'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import {
  TooltipContent, TooltipTrigger, UiTooltip, UiButton, IconCheckOutlineRegular, IconCopyOutlineRegular,
  Message, MessageContent, MessageFooter, Bubble, BubbleContent,
  useClipboardCopy,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { QuestionReplyData } from './question-reply.ts'
import { replyAnswerValues, replyClipboardText } from './question-reply.ts'

type QuestionReplyViewProps =
  PropsRuntime<'conversation.chat.node', 'question-reply'>
  & PropsLocale<'question'>

/** Render recorded questions and answers without an expandable process row. */
export const QuestionReplyView = memo(function QuestionReplyView({ node, t }: QuestionReplyViewProps) {
  return <QuestionReplyBubble data={node.data} t={t} />
})

/**
 * Render one answered batch with questions above their corresponding answers.
 * @param props - Reply data and the question locale translator.
 * @returns The right-aligned, fully visible question-and-answer bubble.
 */
export function QuestionReplyBubble({ data, t }: { data: QuestionReplyData; t: PropsLocale<'question'>['t'] }) {
  const copyText = replyClipboardText(data, t)
  const { copied, onCopy } = useClipboardCopy(copyText)
  return (
    <Message align="end" className="group/qreply my-2" data-question-reply={data.callId} data-reply-outcome={data.outcome}
      role="group" aria-label={t('reply.label')}>
      <MessageContent>
        <Bubble align="end" variant="muted">
          <BubbleContent>
            {data.questions.length === 0
              ? <p className="m-0 whitespace-pre-wrap">{data.text}</p>
              : <dl className="m-0 flex flex-col gap-2">
                {data.questions.map((question) => {
                  const values = replyAnswerValues(data, question.id)
                  return <div key={question.id}>
                    <dt className="flex flex-wrap items-baseline gap-1.5 text-xs text-muted-foreground">
                      {question.header && question.header !== question.question && <span className="font-medium text-foreground">{question.header}</span>}
                      <span>{question.question}</span>
                    </dt>
                    <dd className="m-0 mt-0.5 text-sm font-medium text-foreground">{values.length === 0 ? t('reply.skipped') : values.join(', ')}</dd>
                  </div>
                })}
              </dl>}
          </BubbleContent>
        </Bubble>
        <MessageFooter>
          <span className="text-xs tabular-nums text-muted-foreground">
            {new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', hour12: false }).format(data.time)}
          </span>
          <UiTooltip>
            <TooltipTrigger asChild>
              <UiButton variant="ghost" size="icon-xs" type="button" className="inline-flex items-center justify-center" aria-label={copied ? t('copied') : t('copy')} onClick={onCopy}>
                {copied ? <IconCheckOutlineRegular /> : <IconCopyOutlineRegular />}
              </UiButton>
            </TooltipTrigger>
            <TooltipContent side="bottom" portal={false}>{copied ? t('copied') : t('copy')}</TooltipContent>
          </UiTooltip>
        </MessageFooter>
      </MessageContent>
    </Message>
  )
}
