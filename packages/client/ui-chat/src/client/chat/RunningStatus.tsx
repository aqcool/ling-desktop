/** Running Turn clock isolated from the transcript's render cycle. */
import { memo, useEffect, useState } from 'react'
import { AiTextLoading } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ChatViewSlotProps } from '../contract/slots.ts'
import { formatRunDuration, LIVE_RUN_CLOCK_INTERVAL_MS } from './message-chrome.ts'
import css from './ChatView.styles.ts'

const RUNNING_CLASS = `relative flex flex-col items-start select-none text-[length:calc(var(--dsh-content-font-size,var(--text-sm))-2px)] leading-normal text-primary [--muted-foreground:var(--primary)] data-[holding]:invisible data-[holding]:opacity-0 ${css.running}`
const RUNNING_DIVIDER_CLASS = `pointer-events-none absolute -top-1 inset-x-0 h-px bg-[color-mix(in_srgb,var(--border)_75%,var(--border))] opacity-0 [@media(prefers-reduced-motion:no-preference)]:transition-opacity [@media(prefers-reduced-motion:no-preference)]:duration-160 [@media(prefers-reduced-motion:no-preference)]:ease-out ${css.runningDivider}`
const RUNNING_CONTENT_CLASS = 'mt-1 inline-flex h-7 min-w-0 items-center gap-1.5'

interface RunningStatusProps {
  readonly startTime: number | undefined
  /** Freeze the shown duration while the Client cannot observe the Session. */
  readonly paused: boolean
  /** Keep the slot without showing or announcing the status: the Session stopped before its Turn closed. */
  readonly holding?: boolean
  readonly t: ChatViewSlotProps['t']
}

/**
 * Show live elapsed time after the current Turn's content without announcing ticks.
 * @param props - Current Turn start time, pause state, and localized copy.
 * @returns the running indicator; mount while the Session is running, or holding its slot hidden until the
 * Turn's actions row replaces it.
 */
export const RunningStatus = memo(function RunningStatus({ startTime, paused, holding = false, t }: RunningStatusProps) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (startTime === undefined || paused || holding) return
    setNow(Date.now())
    const timer = setInterval(() => { setNow(Date.now()) }, LIVE_RUN_CLOCK_INTERVAL_MS)
    return () => { clearInterval(timer) }
  }, [startTime, paused, holding])
  const duration = startTime === undefined ? null : formatRunDuration(Math.max(1000, now - startTime), t).map(part => part.text).join('')
  return (
    <div className={RUNNING_CLASS} data-chat-running data-holding={holding ? '' : undefined} aria-hidden={holding || undefined}>
      <span className={RUNNING_DIVIDER_CLASS} aria-hidden="true" />
      <span className={RUNNING_CONTENT_CLASS}>
        <AiTextLoading className="text-sm" texts={[t('chat.deepDiving')]} label={t('chat.deepDiving')} />
        {duration !== null && <span className="tabular-nums text-muted-foreground" aria-hidden>{duration}</span>}
      </span>
    </div>
  )
})
