import { memo, useMemo } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import clsx from 'clsx'
import {
  CommandText, TraceLine, TraceIcon, TraceTitle, TraceCollapsible, TraceCollapsibleTrigger, TraceCollapsibleContent,
  IconApiOutlineRegular, InspectButton, UiCodeBlock, CodeBlockContent, TerminalBlock,
} from '@deepseek-ai/dsh-client-ui-components/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ToolCallViewProps } from '../../contract/slots.ts'
import {
  isBackgroundShellCall,
  isSettledPersistentShellCall,
  isSpilledShellCall,
  localizeTerminalCardModel,
  terminalBlockLabels,
  terminalCardModel,
  terminalFailed,
  terminalExitLabel,
} from '../models/terminal-card-model.ts'
import { formatToolBody, toolRowModel, type ToolRowState } from '../models/tool-call-model.ts'
import { CONVERSATION_NS as NS } from '../../locale.ts'
import { ExitCodeBadge } from '../components/ExitCodeBadge.tsx'
import {
  TOOL_ROW_BODY_WRAP_CLASS,
  TOOL_ROW_ERROR_SUMMARY_CLASS,
  TOOL_ROW_IO_CARD_CLASS,
  TOOL_ROW_IO_DIVIDER_CLASS,
  TOOL_ROW_IO_LABEL_CLASS,
  TOOL_ROW_IO_SECTION_CLASS,
  TOOL_ROW_IO_TEXT_CLASS,
  TOOL_ROW_ROOT_CLASS,
  TOOL_ROW_SEP_CLASS,
  TOOL_ROW_STOPPED_SUMMARY_CLASS,
  TOOL_ROW_SUMMARY_CLASS,
  TOOL_ROW_TERMINAL_CLASS,
  TOOL_ROW_VISUALLY_HIDDEN_CLASS,
} from '../components/ToolRow.tsx'

type BashRowProps = ToolCallViewProps & PropsLocale<'conversation'>

const BASH_ICON = <IconApiOutlineRegular size={14} />

/** Visually hidden status for the color-only running sweep and error tone. */
function stateStatus(state: ToolRowState, t: BashRowProps['t']): string | null {
  switch (state) {
    case 'preparing': return t('row.preparing')
    case 'running': return t('bash.running')
    case 'error': return t('bash.failed')
    case 'stopped': return t('bash.stopped')
    default: return null
  }
}

/**
 * Render expandable Bash output with an accessible lifecycle label. While the
 * call is preparing the row shows the description streamed so far and cannot expand.
 * @param props - tool call, Session sources, locale, and inspection callback.
 * @returns the Bash output row.
 */
export const BashRow = memo(function BashRow({ toolName, block, sessionId, useSessions, inspect, useDisclosure, t }: BashRowProps) {
  const model = useMemo(() => toolRowModel(toolName, block), [toolName, block])
  // An omitted shell workdir is the session workspace; relative values resolve
  // against it before reaching the terminal primitive.
  const cwd = useSessions(list => list.byId[sessionId]?.cwd)
  const terminalModel = useMemo(() => terminalCardModel(block, cwd), [block, cwd])
  const terminal = useMemo(() => terminalModel === null ? null : localizeTerminalCardModel(terminalModel, t), [terminalModel, t])
  const labels = useMemo(() => terminalBlockLabels(t), [t])
  // Exit failures are result data even when the tool call itself succeeds.
  const state = model.state === 'ok' && terminalModel !== null && terminalFailed(terminalModel)
    ? 'error'
    : model.state
  const status = stateStatus(state, t)
  const { expanded, toggle: toggleExpand } = useDisclosure()
  const background = isBackgroundShellCall(block)
  // Failed or interrupted background launches retain raw input/output, as do
  // other execution failures, persistent results, and spill previews.
  const genericBody = terminal === null
    && (model.state === 'error' || isSettledPersistentShellCall(block) || isSpilledShellCall(block) || background)
    && (model.bodyRaw !== null || model.output !== null)
  const expandable = terminal !== null || genericBody
  const open = expanded && expandable
  const body = useMemo(
    () => open && genericBody && model.bodyRaw !== null
      ? formatToolBody(model.variant, model.bodyRaw)
      : null,
    [genericBody, model.bodyRaw, model.variant, open],
  )
  const normalSummary = terminal?.description ?? model.summary
  const exitLabel = terminalExitLabel(terminalModel, t)
  const settlementLine = exitLabel !== null ? null : state === 'error'
    ? model.errorSummary ?? normalSummary
    : state === 'stopped' ? t('bash.stopped') : null
  const running = state === 'running' || state === 'preparing'
  const collapsedContent = useMemo(() => (
    <>
      <span className={TOOL_ROW_SEP_CLASS} data-shimmer-decoration aria-hidden />
      <span className={clsx(
        TOOL_ROW_SUMMARY_CLASS,
        exitLabel === null && state === 'error' && TOOL_ROW_ERROR_SUMMARY_CLASS,
        exitLabel === null && state === 'stopped' && TOOL_ROW_STOPPED_SUMMARY_CLASS,
      )}>
        {settlementLine ?? normalSummary}
      </span>
      {exitLabel !== null && <ExitCodeBadge label={exitLabel} />}
    </>
  ), [exitLabel, normalSummary, settlementLine, state])
  const expandedContent = useMemo(() => {
    if (!open) return undefined
    return (
      <div className={TOOL_ROW_BODY_WRAP_CLASS}>
        {terminal !== null
          ? (
            terminal.transcript !== undefined
              ? <UiCodeBlock size="sm"><CodeBlockContent wrap className="max-h-64">{terminal.transcript}</CodeBlockContent></UiCodeBlock>
              : (
                <TerminalBlock
                  {...terminal.card}
                  maxLines={Infinity}
                  labels={labels}
                  className={TOOL_ROW_TERMINAL_CLASS}
                />
              )
          )
          : (
            <div className={TOOL_ROW_IO_CARD_CLASS}>
              {body !== null && (
                <div className={TOOL_ROW_IO_SECTION_CLASS}>
                  <span className={TOOL_ROW_IO_LABEL_CLASS}>{t('row.input')}</span>
                  {background
                    ? <CommandText className="text-muted-foreground [--dsl-command-whitespace:pre-wrap]" text={body} label={t('row.commandArguments')} />
                    : <span className={TOOL_ROW_IO_TEXT_CLASS}>{body}</span>}
                </div>
              )}
              {body !== null && model.output !== null && (
                <span className={TOOL_ROW_IO_DIVIDER_CLASS} aria-hidden />
              )}
              {model.output !== null && (
                <div className={TOOL_ROW_IO_SECTION_CLASS}>
                  <span className={TOOL_ROW_IO_LABEL_CLASS}>{t('row.output')}</span>
                  <span className={TOOL_ROW_IO_TEXT_CLASS} data-error={state === 'error' || undefined}>
                    {model.output}
                  </span>
                </div>
              )}
            </div>
          )}
        {inspect !== undefined && (
          <InspectButton label={t('row.inspect')} onClick={inspect} />
        )}
      </div>
    )
  }, [background, body, inspect, labels, model.output, open, state, t, terminal])
  const line = (
    <TraceLine {...(running ? { status: 'running' as const } : state === 'error' ? { status: 'error' as const } : {})}>
      <TraceIcon>{BASH_ICON}</TraceIcon>
      <TraceTitle>{t(model.titleKey)}</TraceTitle>
      {collapsedContent}
    </TraceLine>
  )
  return (
    <div className={TOOL_ROW_ROOT_CLASS} data-inspect-scope data-sample="bash" data-variant="bash" data-state={state}>
      {status !== null && <span className={TOOL_ROW_VISUALLY_HIDDEN_CLASS}>{status}</span>}
      {expandable ? (
        <TraceCollapsible open={open} onOpenChange={toggleExpand}>
          <TraceCollapsibleTrigger>{line}</TraceCollapsibleTrigger>
          <TraceCollapsibleContent>{expandedContent}</TraceCollapsibleContent>
        </TraceCollapsible>
      ) : line}
    </div>
  )
})

/** Registers the standalone Bash conversation-row sample. */
export const bashToolviewSample = {
  name: 'bash-toolview-sample',
  inject: ['slots'],
  apply(ctx: Context): void {
    ctx.slots.inject('tool.call.toolview', () =>
      ctx.slots.register({ name: 'tool.call.toolview', key: 'bash', locale: NS }, BashRow))
  },
}
