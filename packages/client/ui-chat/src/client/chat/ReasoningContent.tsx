/** Official reasoning content and its default Body Slot adapter. */
import { memo, useMemo } from 'react'
import { AiReasoning, MarkdownText } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { FactoryComponentPropsOf, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { markdownLabels } from '../markdown-labels.ts'

type ReasoningBodyProps = PropsRuntime<'conversation.chat.reasoning.body'>

/**
 * Render compact reasoning with caller-supplied labels or Chat's defaults.
 * @param props - display text, streaming state, optional localized labels, and the Factory's locale seat; no Session is required.
 * @returns the standard reasoning content; supplied labels are used without merging defaults.
 */
export const ReasoningContent = memo(function ReasoningContent({ text, running, labels, t }: FactoryComponentPropsOf<'conversation.chat.reasoning.content'>) {
  const resolvedLabels = useMemo(() => labels ?? markdownLabels(t), [labels, t])
  return <MarkdownText text={text} streaming={running} labels={resolvedLabels} variant="compact" />
})

/** Native disclosure for the default body. Plugins can still request the Markdown factory. */
export function DefaultReasoningBody({ text, running }: ReasoningBodyProps) {
  return <AiReasoning steps={[{ id: 'thought', kind: 'thought', text }]} streaming={running} />
}
