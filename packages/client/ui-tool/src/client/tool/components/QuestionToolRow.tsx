/** Question-owned summary action and transcript disclosure. */
import { UiButton, DisclosureRow, IconQuestionOutlineRegular, InspectButton, TextShimmer } from '@deepseek-ai/dsh-client-ui-primitives/client'
import {
  TOOL_ROW_BODY_WRAP_CLASS,
  TOOL_ROW_IO_CARD_CLASS,
  TOOL_ROW_IO_DIVIDER_CLASS,
  TOOL_ROW_IO_LABEL_CLASS,
  TOOL_ROW_IO_SECTION_CLASS,
  TOOL_ROW_IO_TEXT_CLASS,
  TOOL_ROW_LEADING_CLASS,
  TOOL_ROW_ROOT_CLASS,
  TOOL_ROW_SEP_CLASS,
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
  return (
    <div className={TOOL_ROW_ROOT_CLASS} data-inspect-scope data-variant="others" data-tool="ask_user_question" data-state={state}>
      {state === 'running' && <span className={TOOL_ROW_VISUALLY_HIDDEN_CLASS}>{t('row.running')}</span>}
      <DisclosureRow
        leadingClassName={TOOL_ROW_LEADING_CLASS} titleClassName="font-normal"
        icon={<IconQuestionOutlineRegular />} title={t('ask.rowTitle')}
        running={state === 'running'} open={open} expandable={expandable}
        keepContentWhenOpen onToggle={toggle}
        collapsedContent={<>
          {summary !== '' && <>
            <span className={TOOL_ROW_SEP_CLASS} aria-hidden />
            <span className={TOOL_ROW_SUMMARY_CLASS}><TextShimmer active={state === 'running'}>{summary}</TextShimmer></span>
          </>}
          <UiButton variant="ghost" size="sm" type="button" className="ml-2 inline-flex h-5.5 flex-none items-center gap-1 [font-family:inherit] text-[calc(max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))-1px)] leading-none whitespace-nowrap transition-[background] duration-100 ease-in-out [&_svg]:size-[13px]"
            {...buttonHandlers}>
            <IconQuestionOutlineRegular />{panelLabel}
          </UiButton>
        </>}
      >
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
      </DisclosureRow>
    </div>
  )
}
