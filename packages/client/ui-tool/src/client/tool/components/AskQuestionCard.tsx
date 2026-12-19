/** Ask-user transcript rendering from validated plain card data. @module */

import type { AskQuestionCardModel } from '../models/ask-question-card-model.ts'

const CARD_CLASS = 'my-1 ml-1 flex max-h-[360px] flex-col gap-4 overflow-y-auto rounded-lg border border-solid border-border bg-background px-5 py-4'
const TEXT_CLASS = 'm-0 whitespace-pre-wrap wrap-anywhere text-[length:var(--dsh-content-font-size,var(--text-sm))] leading-normal'

/**
 * Render a validated ask-user transcript from plain card data.
 * @param props - Localized transcript card data.
 * @returns the readable answered or unanswered question list.
 */
export function AskQuestionCard({ card }: { card: AskQuestionCardModel }) {
  if (card.kind === 'unanswered') {
    return (
      <div className={CARD_CLASS}>
        <p className="m-0 text-[length:var(--dsh-content-font-size,var(--text-sm))] leading-normal text-foreground">{card.verdict}</p>
        <ul className="m-0 flex flex-col gap-2 pl-5">
          {card.questions.map(question => (
            <li className="whitespace-pre-wrap wrap-anywhere text-[length:var(--dsh-content-font-size,var(--text-sm))] leading-normal text-muted-foreground" key={question.id}>{question.question}</li>
          ))}
        </ul>
      </div>
    )
  }
  return (
    <dl className={CARD_CLASS}>
      {card.questions.map(question => (
        <div className="flex min-w-0 flex-col gap-0.5" key={question.id}>
          <dt className={`${TEXT_CLASS} text-muted-foreground`}>{question.question}</dt>
          <dd className={`${TEXT_CLASS} text-foreground`}>
            {question.answers.length === 0
              ? <span className="text-muted-foreground">{card.skippedLabel}</span>
              : question.answers.map((answer, index) => (
                <span className="block" key={`${question.id}-${String(index)}`}>{answer}</span>
              ))}
          </dd>
        </div>
      ))}
    </dl>
  )
}
