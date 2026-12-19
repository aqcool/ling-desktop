/** Read-only historical /team failures and fallback output. */
import { TraceLine, TraceIcon, TraceTitle, TraceCollapsible, TraceCollapsibleTrigger, TraceCollapsibleContent, UiCodeBlock, CodeBlockContent, IconAgentsOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-chat/client'
import { assertNever } from '@deepseek-ai/dsh-util-values'
import type { NS } from './locales.ts'

/** Framework command data and the owning Team dictionary. */
export type TeamCommandRowProps = PropsRuntime<'conversation.chat.commandview'> & PropsLocale<typeof NS>

const TEAM_ICON = <IconAgentsOutlineRegular size={14} />

function commandSummary(node: TeamCommandRowProps['node'], t: TeamCommandRowProps['t']): string {
  const outcome = node.outcome
  if (outcome === null) return t('command.running')
  switch (outcome.kind) {
    case 'success':
      return outcome.text || t('command.done')
    case 'error': {
      const reason = outcome.text?.trim().split(/\r?\n/u)[0]
      return reason ? t('command.failedReason', { reason }) : t('command.failed')
    }
    /* v8 ignore next -- CommandNode restricts outcomes to success or error. */
    default: return assertNever(outcome.kind)
  }
}

/**
 * Render the recorded Team command with the shared agent glyph and disclosure.
 * @param props - command record and localized Team text.
 * @returns an outcome row; recorded failures and multiline output remain expandable.
 */
export function TeamCommandRow({ node, t }: Pick<TeamCommandRowProps, 'node' | 't'>) {
  const running = node.outcome === null
  const failed = node.outcome?.kind === 'error'
  const summary = commandSummary(node, t)
  const body = node.outcome?.text
  const expandable = body !== undefined && body !== '' && (failed || body.includes('\n'))
  const line = (
    <TraceLine {...(running ? { status: 'running' as const } : failed ? { status: 'error' as const } : {})}>
      <TraceIcon>{TEAM_ICON}</TraceIcon>
      <TraceTitle>{t('command.title')}</TraceTitle>
      <span className="truncate">{summary}</span>
    </TraceLine>
  )
  return (
    <div className="my-1" data-team-command data-state={running ? 'running' : failed ? 'error' : 'ok'} aria-busy={running || undefined}>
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
}
