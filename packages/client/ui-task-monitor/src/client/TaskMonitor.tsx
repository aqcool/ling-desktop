import { UiButton, Spinner, StateDot } from '@deepseek-ai/dsh-client-ui-components/client'
import { useCallback, useEffect, useState } from 'react'
import type { ToolCallBlock, ToolChatData } from '@deepseek-ai/dsh-client-ui-chat/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type {} from '@deepseek-ai/dsh-client-ui-session-status/client'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { NS } from './locales.ts'

type Props = PropsRuntime<'conversation.session.panel.section'> & PropsLocale<typeof NS>
type Translate = Props['t']

type Stage = 'model' | 'retry' | 'compacting' | 'waiting' | 'connecting' | 'searching' | 'working' | 'solving'
  | 'composing' | 'complete' | 'stopped' | 'failed' | 'limit' | 'blocked'

function toolStage(name: string) {
  if (/^(subagents?|spawn_agent|send_message|wait_agent|followup_task)$/i.test(name)) return 'connecting'
  if (/^(web_?search|web_?fetch|fetch_content|find|grep|ls|read(_file)?|search|glob)$/i.test(name)) return 'searching'
  return 'working'
}

function toolLabel(call: ToolCallBlock, t: Translate): string {
  const description = call.args.textPrefix('description', 120)?.trim()
  if (description) return description
  const path = call.args.text('path') ?? call.args.text('file_path')
  return path?.split(/[\\/]/).at(-1) || call.name || t('tool')
}

function Elapsed({ start, end, t }: { start: number; end: number | undefined; t: Translate }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (end !== undefined) return
    const timer = setInterval(() => { setNow(Date.now()) }, 1000)
    return () => { clearInterval(timer) }
  }, [end])
  const seconds = Math.max(0, Math.floor(((end ?? now) - start) / 1000))
  const time = String(Math.floor(seconds / 60)) + ':' + String(seconds % 60).padStart(2, '0')
  return <span className="ml-auto shrink-0 tabular-nums text-muted-foreground">{t('elapsed', { time })}</span>
}

// Use the same reveal path as browser Find for collapsed turns and groups.
function revealCall(button: HTMLElement, id: string, rootId: string, dismiss: () => void): void {
  const frame = button.closest('[data-chat-aside]')?.parentElement
  const find = (key: string) => frame?.querySelector<HTMLElement>(`[data-chat-call-id="${CSS.escape(key)}"]`)
  const row = find(id) ?? find(rootId)
  if (!row) return
  if (row.closest('[hidden="until-found"]')) row.dispatchEvent(new Event('beforematch', { bubbles: true }))
  dismiss()
  requestAnimationFrame(() => {
    if (row.isConnected) row.scrollIntoView({ block: 'center', inline: 'nearest' })
  })
}

const dots = {
  complete: 'bg-emerald-500', failed: 'bg-destructive', waiting: 'bg-amber-500',
  stopped: 'bg-muted-foreground', preparing: 'bg-blue-500', running: 'bg-blue-500',
}

function callStatus(call: ToolCallBlock, waitingId: unknown, closed: boolean) {
  if ('kind' in call) {
    if (call.error?.code === 'interrupted') return 'stopped'
    return call.isError ? 'failed' : 'complete'
  }
  if (closed) return 'stopped'
  if (waitingId === call.callId) return 'waiting'
  return call.phase === 'preparing' ? 'preparing' : 'running'
}

interface Call {
  call: ToolCallBlock
  rootId: string
}

function history(roots: readonly ToolChatData[]): Call[] {
  const calls: Call[] = []
  function visit(call: ToolCallBlock, rootId: string) {
    calls.push({ call, rootId })
    for (const child of call.subCalls) visit(child, rootId)
  }
  for (const { root } of roots) visit(root, root.callId)
  return calls
}

function ToolHistory({ calls, start, end, waitingId, dismissOverlay, t }: Pick<Props, 'dismissOverlay' | 't'> & {
  calls: readonly Call[]
  start: number | undefined
  end: number | undefined
  waitingId: unknown
}) {
  const [expanded, setExpanded] = useState(true)
  const [all, setAll] = useState(false)
  const count = String(calls.length)
  const handleButtonClick = useCallback(() => { setExpanded(!expanded) }, [setExpanded, expanded])
  const buttonHandlers = { onClick: () => { setAll(!all) } }
  return (
    <>
      <div className="flex min-h-6 items-center gap-1">
        {calls.length > 0 && (
          <UiButton variant="ghost" size="sm" type="button" aria-expanded={expanded} onClick={handleButtonClick}
            className="flex min-w-0 items-center gap-1 p-0">
            <span className="truncate">{t('calls', { count })}</span>
            <svg aria-hidden="true" className={`size-3 shrink-0 motion-safe:transition-transform ${expanded ? 'rotate-90' : ''}`}
              viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="m4 2 4 4-4 4" />
            </svg>
          </UiButton>
        )}
        {start !== undefined && <Elapsed start={start} end={end} t={t} />}
      </div>
      {expanded && calls.length > 0 && (
        <div>
          <div className="space-y-0.5">
            {(all ? calls : calls.slice(-4)).map(({ call, rootId }) => {
              const label = toolLabel(call, t)
              const status = callStatus(call, waitingId, end !== undefined)
              const duration = 'kind' in call && call.callTime !== null && call.time >= call.callTime
                ? ((call.time - call.callTime) / 1000).toFixed(1) : undefined
              const buttonHandlers = {
                onClick: (event) => { revealCall(event.currentTarget, call.callId, rootId, dismissOverlay) },
              } satisfies React.ComponentProps<typeof UiButton>
              return (
                <UiButton variant="ghost" size="sm" key={call.callId} type="button" data-monitor-call={status}
                  className="group/call flex w-full items-center gap-2 py-0 pl-1 pr-1.5 text-left"
                  title={label + ' · ' + t(status)}
                  {...buttonHandlers}>
                  <span aria-hidden="true" className="relative flex h-6 w-3 shrink-0 items-center justify-center before:absolute before:inset-y-0 before:w-px before:bg-border group-first/call:before:top-1/2 group-last/call:before:bottom-1/2">
                    <span className={`relative size-1.5 rounded-full ring-2 ring-background ${dots[status]}`} />
                  </span>
                  <span className="min-w-0 flex-1 truncate group-data-[monitor-call=running]/call:font-semibold">{label}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground group-data-[monitor-call=running]/call:text-blue-500">
                    {duration !== undefined && status === 'complete' ? t('seconds', { time: duration }) : t(status)}
                  </span>
                </UiButton>
              )
            })}
          </div>
          {calls.length > 4 && (
            <UiButton variant="ghost" size="sm" type="button" aria-expanded={all} {...buttonHandlers}
              className="px-0">
              {all ? t('less') : t('more', { count })}
            </UiButton>
          )}
        </div>
      )}
    </>
  )
}

/**
 * Read the Chat target's latest Turn, including tool nodes hidden by a folded transcript.
 * @param props - Session hooks and the panel's overlay action.
 * @returns The live progress section, absent before the first Turn.
 */
export function TaskMonitor({ sessionId, useChat, useSession, useSessionStatus, dismissOverlay, t }: Props) {
  const turn = useChat(({ timeline }) => {
    const id = timeline.turnOrder.at(-1)
    return id === undefined ? undefined : timeline.turns.get(id)
  })
  const running = useSession(s => s.running)
  const pending = useSessionStatus(s => s.get(sessionId)?.pendingInteraction)
  const roots = useChat(({ nodes }) => turn && nodes.turnDataSource(turn.turn, 'tool-call').getSnapshot())
  const streaming = useChat(({ nodes }) => {
    if (!turn || turn.end) return
    const last = nodes.turnDataSource(turn.turn, 'assistant-step').getSnapshot().at(-1)
    if (last?.status === 'running') return last.blocks.at(-1)?.kind
  })
  const retry = useChat(({ nodes }) => turn && !turn.end &&
    nodes.turnDataSource(turn.turn, 'model-retry').getSnapshot().at(-1)?.current.retryState === 'scheduled')
  const compacting = useChat(({ nodes }) => turn && !turn.end &&
    nodes.turnDataSource(turn.turn, 'compaction').getSnapshot().some(c => c.kind === 'compaction-progress' && c.status === 'running'))
  if (!turn || !roots || (!turn.start && !turn.end && !running)) return null

  const calls = history(roots)
  const active = calls.findLast(({ call }) => !('kind' in call))?.call
  const reason = turn.end?.data.reason.kind
  function currentStage(): Stage {
    if (reason === 'completed') return 'complete'
    if (reason === 'error') return 'failed'
    if (reason === 'blocked') return 'blocked'
    if (reason === 'max-tokens') return 'limit'
    if (reason !== undefined) return 'stopped'
    if (pending) return 'waiting'
    if (compacting) return 'compacting'
    if (retry) return 'retry'
    if (active) return toolStage(active.name)
    if (streaming === 'reasoning') return 'solving'
    return streaming === 'text' ? 'composing' : 'model'
  }
  const stage = currentStage()
  const label = active && (stage === 'working' || stage === 'searching')
    ? t(stage) + ' · ' + toolLabel(active, t) : t(stage)
  return (
    <div data-monitor-kind="primary" data-monitor-status={stage} className="group space-y-1.5 px-1.5 pb-1 text-xs text-foreground">
      <div className="flex min-h-6 items-center gap-2.5">
        {reason === undefined && pending === undefined
          ? <Spinner aria-hidden="true" aria-label={undefined} />
          : <StateDot state={stage === 'complete' ? 'done' : stage === 'failed' ? 'error' : pending ? 'warning' : 'idle'} />}
        <span role="status" title={label} className="min-w-0 flex-1 truncate text-sm font-semibold group-data-[monitor-status=failed]:text-destructive group-data-[monitor-status=waiting]:text-amber-600">
          {label}
        </span>
      </div>
      <ToolHistory key={`${sessionId}:${turn.turn}`} calls={calls} start={turn.start?.time} end={turn.end?.time}
        waitingId={pending && 'callId' in pending ? pending.callId : undefined} dismissOverlay={dismissOverlay} t={t} />
    </div>
  )
}
