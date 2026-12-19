/** Question-owned summary action and transcript disclosure. */
import { UiButton, TraceLine, TraceIcon, TraceTitle, TraceCollapsible, TraceCollapsibleTrigger, TraceCollapsibleContent, IconQuestionOutlineRegular, InspectButton } from '@deepseek-ai/dsh-client-ui-primitives/client'
import {
  TOOL_ROW_BODY_WRAP_CLASS,
  TOOL_ROW_IO_CARD_CLASS,
  TOOL_ROW_IO_DIVIDER_CLASS,
  TOOL_ROW_IO_LABEL_CLASS,
  TOOL_ROW_IO_SECTION_CLASS,
  TOOL_ROW_IO_TEXT_CLASS,
  TOOL_ROW_ROOT_CLASS,
  TOOL_ROW_SUMMARY_CLASS,
  TOOL_ROW_VISUALLY_HIDDEN_CLASS,
  type ToolRowProps,
} from './ToolRow.tsx'
import { formatToolBody } from '../models/tool-call-model.ts'
import { AskQuestionCard } from './AskQuestionCard.tsx'

type QuestionToolRowProps = Pick<ToolRowProps,
  'useDisclosure' | 't' | 'summary' | 'bodyRaw' | 'output' | 'askQuestion' | 'state' | 'inspect'> & {
    readonly openPanel: () => boolean
    readonly panelLabel: string
  }

/**
 * Render a question with its answer-panel entry point.
 * @param props - Question transcript, panel action, and disclosure state.
 * @returns The question's summary and optional expanded record.
 */
export function QuestionToolRow({
  useDisclosure, t, summary, bodyRaw, output, askQuestion, state, inspect, openPanel, panelLabel,
}: QuestionToolRowProps) {
  const { expanded, toggle } = useDisclosure()
  const expandable = bodyRaw != null || output != null || askQuestion != null
  const open = expanded && expandable
  const buttonHandlers = {
    onClick: (event) => { event.stopPropagation(); if (!openPanel()) toggle() },
    onKeyDown: (event) => { if (event.key === 'Enter' || event.key === ' ') event.stopPropagation() },
  } satisfies React.ComponentProps<typeof UiButton>
  const line = (
    <TraceLine {...(state === 'running' && { status: 'running' as const })}>
      <TraceIcon><IconQuestionOutlineRegular /></TraceIcon>
      <TraceTitle>{t('ask.rowTitle')}</TraceTitle>
      {summary !== '' && <span className={TOOL_ROW_SUMMARY_CLASS}>{summary}</span>}
    </TraceLine>
  )
  return (
    <div className={TOOL_ROW_ROOT_CLASS} data-inspect-scope data-variant="others" data-tool="ask_user_question" data-state={state}>
      {state === 'running' && <span className={TOOL_ROW_VISUALLY_HIDDEN_CLASS}>{t('row.running')}</span>}
      <TraceCollapsible open={open} onOpenChange={toggle}>
        <div className="flex min-w-0 items-center gap-2">
          {expandable ? <TraceCollapsibleTrigger>{line}</TraceCollapsibleTrigger> : line}
          <UiButton variant="ghost" size="sm" type="button" {...buttonHandlers}>
            <IconQuestionOutlineRegular />{panelLabel}
          </UiButton>
        </div>
        <TraceCollapsibleContent>
          {open && <div className={TOOL_ROW_BODY_WRAP_CLASS}>
            {askQuestion != null ? <AskQuestionCard card={askQuestion} /> : <div className={TOOL_ROW_IO_CARD_CLASS}>
              {bodyRaw != null && <div className={TOOL_ROW_IO_SECTION_CLASS}>
                <span className={TOOL_ROW_IO_LABEL_CLASS}>{t('row.input')}</span>
                <span className={TOOL_ROW_IO_TEXT_CLASS}>{formatToolBody('others', bodyRaw)}</span>
              </div>}
              {bodyRaw != null && output != null && <span className={TOOL_ROW_IO_DIVIDER_CLASS} aria-hidden />}
              {output != null && <div className={TOOL_ROW_IO_SECTION_CLASS}>
                <span className={TOOL_ROW_IO_LABEL_CLASS}>{t('row.output')}</span><span className={TOOL_ROW_IO_TEXT_CLASS}>{output}</span>
              </div>}
            </div>}
            {inspect !== undefined && <InspectButton label={t('row.inspect')} onClick={inspect} />}
          </div>}
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </div>
  )
}
