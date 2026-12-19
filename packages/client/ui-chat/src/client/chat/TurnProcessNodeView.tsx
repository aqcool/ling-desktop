import { memo } from 'react'
import { UiButton, TraceLine, TraceTitle, IconChevronDownOutlineRegular } from '@deepseek-ai/dsh-client-ui-components/client'
import type { ChatNodeViewProps } from '../contract/slots.ts'
import { turnProcessAlwaysOpen } from '../contract/turn-process.ts'
import { formatRunDuration } from './message-chrome.ts'

/** Settled Turn duration and process disclosure above its content. */
export const TurnProcessNodeView = memo(function TurnProcessNodeView({
  node, turnProcess, t,
}: ChatNodeViewProps<'turn-process'>) {
  if (turnProcess === undefined) throw new Error('turn-process node requires Turn process owner state')
  const open = !turnProcess.foldable || turnProcess.open
  const turn = node.location.kind === 'turn' || node.location.kind === 'step'
    ? node.location.turn
    : undefined
  if (turn?.status !== 'closed') return null
  const canCollapse = turnProcess.foldable && turnProcess.hasContent && !turnProcessAlwaysOpen(node)
  const reason = turn.end?.data.reason.kind
  const stopped = reason === 'aborted' || reason === 'interrupted'
  const elapsedMs = turn.start === undefined || turn.end === undefined ? undefined
    : Math.max(1000, turn.end.time - turn.start.time)
  const duration = elapsedMs === undefined || stopped || reason === 'error' ? undefined
    : formatRunDuration(elapsedMs, t)
  // Other end reasons retain elapsed time; only stops and failure replace it.
  const label = stopped ? t('message.stopped')
    : reason === 'error' ? t('message.turnProcess.failed')
      : duration === undefined ? t('message.turnProcess.worked')
        : t('message.turnProcess.took')
  const announcement = stopped ? t('message.stopped')
    : reason === 'error' ? t('message.turnProcess.failed')
      : t('message.turnProcess.worked')
  const buttonHandlers = {
    onClick: (event) => {
      event.currentTarget.focus()
      turnProcess.setOpen(!open)
    },
  } satisfies React.ComponentProps<typeof UiButton>
  return (
    <>
      <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">{announcement}</span>
      <UiButton variant="ghost" size="sm"
        type="button"
        className="group my-1 inline-flex w-fit items-center gap-1.5 px-1 py-0.5 text-left font-normal text-muted-foreground disabled:cursor-default"
        data-open={open || undefined}
        data-turn-process={node.data.turn}
        data-turn-process-messages={node.data.messageCount}
        data-turn-process-tool-calls={node.data.toolCallCount}
        data-turn-process-subagents={node.data.subagentCount}
        disabled={!canCollapse}
        aria-expanded={turnProcess.hasContent ? open : undefined}
        {...buttonHandlers}
      >
        <TraceLine {...(reason === 'error' && { status: 'error' as const })}>
          <TraceTitle>
            {label}
            {duration?.map((part, index) => (
              <span key={index} className={part.numeric ? 'tabular-nums' : undefined}>{part.text}</span>
            ))}
          </TraceTitle>
        </TraceLine>
        {canCollapse && (
          <IconChevronDownOutlineRegular
            className={open ? 'size-3.5 shrink-0 rotate-180 transition-transform duration-150' : 'size-3.5 shrink-0 transition-transform duration-150'}
          />
        )}
      </UiButton>
    </>
  )
})
