import { memo } from 'react'
import type { ChatViewSlotProps } from '../contract/slots.ts'
import { TraceLine, TraceIcon, TraceTitle, TraceCollapsible, TraceCollapsibleTrigger, TraceCollapsibleContent, UiCodeBlock, CodeBlockContent, IconApiOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'

type CommandRowState = 'running' | 'ok' | 'error'

const COMMAND_ICON = <IconApiOutlineRegular size={14} />

interface CommandStatusRowProps {
  title: string
  state: CommandRowState
  summary: string
  body: string | null
  t: ChatViewSlotProps['t']
}

/** Render a running or settled status with optional multiline details.
 * @param props - localized labels, status, and expandable content.
 * @returns the status row.
 */
export const CommandStatusRow = memo(function CommandStatusRow({ title, state, summary, body, t }: CommandStatusRowProps) {
  const running = state === 'running'
  const failed = state === 'error'
  const expandable = body !== null
  const line = (
    <TraceLine {...(running ? { status: 'running' as const } : failed ? { status: 'error' as const } : {})}>
      <TraceIcon>{COMMAND_ICON}</TraceIcon>
      <TraceTitle>{title}</TraceTitle>
      <span className="truncate">{summary}</span>
    </TraceLine>
  )
  return (
    <div className="my-1" data-variant="others" data-state={state}>
      {running && <span className="sr-only">{t('row.running')}</span>}
      {failed && <span className="sr-only">{t('row.failed')}</span>}
      {expandable ? (
        <TraceCollapsible>
          <TraceCollapsibleTrigger>{line}</TraceCollapsibleTrigger>
          <TraceCollapsibleContent>
            <UiCodeBlock size="sm"><CodeBlockContent wrap className="max-h-64">{body}</CodeBlockContent></UiCodeBlock>
          </TraceCollapsibleContent>
        </TraceCollapsible>
      ) : line}
    </div>
  )
})
