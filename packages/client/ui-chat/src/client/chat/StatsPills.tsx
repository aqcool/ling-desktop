/** Composer activity and usage read independent whole-Session projections. */

import { useCallback, memo, type ReactNode } from 'react'
import {
  TooltipContent, TooltipTrigger, UiTooltip, Popover, PopoverAnchor, PopoverContent, preservePanelFocus,
  UiButton, IconDatabaseOutlineRegular, IconGaugeOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-components/client'
import type { UseProjection } from '@deepseek-ai/dsh-api-session-controller/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionStatsProjection } from '@deepseek-ai/dsh-session-stats/client'
import type { TokenUsageProjection } from '@deepseek-ai/dsh-token-meter/client'
import type { ChatViewSlotProps, PerformanceUsageInjected } from '../contract/slots.ts'
import { formatTokensPerSecond } from './message-chrome.ts'
import { formatCacheHitPercent, formatExactTokens, formatTokens } from './token-format.ts'
import { STAT_DIALOG_CLASSES, useStatDialog } from './stat-dialog.ts'

const ANCHOR_CLASS = 'inline-flex shrink-0'
const PILL_CLASS = 'inline-flex size-8 shrink-0 items-center justify-center text-muted-foreground [&_svg]:size-4'
const LABEL_CLASS = 'sr-only'
const SEP_CLASS = 'mx-1.5 text-border'

/**
 * Compact duration: 45.2s under a minute, 2m42s from there on.
 * @param ms - duration in milliseconds.
 * @param t - Composer translations for the active locale.
 * @returns display string.
 */
export function formatDuration(ms: number, t: ChatViewSlotProps['t']): string {
  const s = ms / 1_000
  if (s < 60) return t('duration.compactSeconds', { seconds: Math.round(s * 10) / 10 })
  const whole = Math.round(s)
  return t('duration.compactMinutes', {
    minutes: Math.floor(whole / 60),
    seconds: whole % 60,
  })
}

/**
 * Display-ready cache-hit share of prompt-side input over the whole durable log.
 * @param usage - the session's token-usage projection value.
 * @returns integer text when integer rounding stays below 100, otherwise the
 * minimum decimal precision that still rounds below 100; a full hit returns
 * 100, and no billed input returns null.
 */
export function cacheHitPercent(usage: TokenUsageProjection): string | null {
  const denominator = billedInputTokens(usage)
  return formatCacheHitPercent(usage.cacheReadTokens, denominator)
}

/**
 * Sum the three disjoint prompt-side billing buckets.
 * @param usage - the session's token-usage projection value.
 * @returns billed input tokens.
 */
export function billedInputTokens(usage: TokenUsageProjection): number {
  return usage.uncachedInputTokens + usage.cacheReadTokens + usage.cacheWriteTokens
}

type Translate = ChatViewSlotProps['t']

/** Hooks and locale shared by composer statistics. */
export interface StatPillProps extends InjectFace<PerformanceUsageInjected> {
  useProjection: UseProjection
  /** The owning toolbar's locale seat. */
  t: Translate
}

/** Toolbar entry id carried as `data-composer-stat` on each pill. */
type StatId = 'activity' | 'usage'

interface PillContent {
  stat: StatId
  icon: ReactNode
  label: ReactNode
  /** The full reading used as an accessible name and tooltip. */
  text: string
}

function exactCount(value: number, t: Translate): string {
  return t('message.turnUsage.count', { count: formatExactTokens(value, t) })
}

/** One or two reading segments, visually joined by a separator glyph. */
function reading(first: string, second: string | null): Pick<PillContent, 'label' | 'text'> {
  if (second === null) return { label: first, text: first }
  return {
    label: (
      <>
        {first}
        <span className={SEP_CLASS} aria-hidden>·</span>
        {second}
      </>
    ),
    text: `${first} · ${second}`,
  }
}

function decodeSpeed(stats: SessionStatsProjection, t: Translate): string {
  return t('message.tokensPerSecond', {
    tps: formatTokensPerSecond(stats.decodeTokens / (stats.decodeMs / 1_000)),
  })
}

/** A static reading: used when the pill has no dialog rows or the mode is Compact. */
function PlainPill({ stat, icon, label, text }: PillContent) {
  return (
    <span className={ANCHOR_CLASS} data-composer-stat={stat}>
      {/* No dialog carries a static reading, so a tap also pins the full text. */}
      <UiTooltip openOnClick delayMs={200}>
        <TooltipTrigger asChild>
          <span className={PILL_CLASS} role="img" aria-label={text} tabIndex={0}>
            {icon}
            <span className={LABEL_CLASS}>{label}</span>
          </span>
        </TooltipTrigger>
        <TooltipContent side="top" portal>{text}</TooltipContent>
      </UiTooltip>
    </span>
  )
}

/**
 * A pill button opening its own portaled dialog. Each pill owns its open
 * state; useStatDialog closes it on Escape or an outside pointerdown or click,
 * so at most one dialog is open across the dock.
 */
function DialogPill({ stat, icon, label, text, title, titleValue, children }: PillContent & {
  title: string
  titleValue?: string
  children: ReactNode
}) {
  const { open, setOpen, rootRef, panelRef } = useStatDialog()
  const handleButtonClick = useCallback(() => { setOpen(!open) }, [setOpen, open])
  return (
    <span ref={rootRef} className={ANCHOR_CLASS} data-composer-stat={stat}>
      {/* The open dialog already shows every figure; a tooltip would cover it. */}
      <UiTooltip disabled={open} delayMs={200}>
        <TooltipTrigger asChild>
          <UiButton variant="ghost" size="icon-sm"
            type="button"
            className="text-muted-foreground aria-expanded:bg-accent"
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-label={text}
            onClick={handleButtonClick}
          >
            {icon}
            <span className={LABEL_CLASS}>{label}</span>
          </UiButton>
        </TooltipTrigger>
        <TooltipContent side="top" portal>{text}</TooltipContent>
      </UiTooltip>
      {open && <Popover open>
        <PopoverAnchor virtualRef={rootRef} />
        <PopoverContent side="top" align="start" sideOffset={6} collisionPadding={12}
          onOpenAutoFocus={preservePanelFocus} onCloseAutoFocus={preservePanelFocus} ref={panelRef}
          className={STAT_DIALOG_CLASSES.panel}
          role="dialog"
          aria-label={title}
        >
          <div className={STAT_DIALOG_CLASSES.title}>
            <span className={STAT_DIALOG_CLASSES.titleLabel}>
              {icon}
              {title}
            </span>
            {titleValue !== undefined && <span className={STAT_DIALOG_CLASSES.titleValue}>{titleValue}</span>}
          </div>
          <div className={STAT_DIALOG_CLASSES.titleRule} aria-hidden />
          {children}
        </PopoverContent>
      </Popover>}
    </span>
  )
}

/**
 * Turn and step counts with whole-session speed, opening the time and speed
 * dialog; Compact keeps only the speed reading.
 */
export const ActivityPill = memo(function ActivityPill({ useProjection, usePerformanceUsage, t }: StatPillProps) {
  const mode = usePerformanceUsage(value => value)
  const stats = useProjection('sessionStats')
  if (stats === undefined || stats.steps === 0) return null
  const speed = stats.decodeMs > 0 ? decodeSpeed(stats, t) : null
  const icon = <IconGaugeOutlineRegular />
  if (mode === 'compact') {
    if (speed === null) return null
    return <PlainPill stat="activity" icon={icon} {...reading(speed, null)} />
  }
  const counts = t('stats.counts', { turns: stats.turns, steps: stats.steps })
  const content: PillContent = { stat: 'activity', icon, ...reading(counts, speed) }
  if (stats.llmMs <= 0 && stats.toolMs <= 0 && stats.ttftSteps <= 0 && speed === null) return <PlainPill {...content} />
  return (
    // The counts head the dialog, so a cut-off reading stays complete once the dialog opens.
    <DialogPill {...content} title={t('stats.dialog.title')} titleValue={counts}>
      <dl className={STAT_DIALOG_CLASSES.details} data-session-stats-details>
        {stats.llmMs > 0 && (
          <>
            <dt>{t('stats.dialog.llmTime')}</dt>
            <dd>{formatDuration(stats.llmMs, t)}</dd>
          </>
        )}
        {stats.toolMs > 0 && (
          <>
            <dt>{t('stats.dialog.toolTime')}</dt>
            <dd>{formatDuration(stats.toolMs, t)}</dd>
          </>
        )}
        {stats.ttftSteps > 0 && (
          <>
            <dt>{t('stats.dialog.ttft')}</dt>
            <dd>{formatDuration(stats.ttftMs / stats.ttftSteps, t)}</dd>
          </>
        )}
        {speed !== null && (
          <>
            <dt>{t('stats.dialog.speed')}</dt>
            <dd>{speed}</dd>
          </>
        )}
      </dl>
    </DialogPill>
  )
})

/** Whole-log token total and cache hit; Compact keeps only the cache hit. */
export const UsagePill = memo(function UsagePill({ useProjection, usePerformanceUsage, t }: StatPillProps) {
  const mode = usePerformanceUsage(value => value)
  const usage = useProjection('tokenUsage')
  // Gated on actual token activity: a session whose steps all settled without
  // billing (e.g. every request failed) shows no usage pill.
  if (usage === undefined || (billedInputTokens(usage) === 0 && usage.outputTokens === 0)) return null
  const cacheHit = cacheHitPercent(usage)
  const cacheHitText = cacheHit !== null ? t('stats.cacheHit', { percent: cacheHit }) : null
  const icon = <IconDatabaseOutlineRegular />
  if (mode === 'compact') {
    return cacheHitText === null ? null : <PlainPill stat="usage" icon={icon} {...reading(cacheHitText, null)} />
  }
  // Same aggregate as the Turn pill's totalTokens: every prompt-side billing bucket plus output.
  const total = billedInputTokens(usage) + usage.outputTokens
  const totalText = t('message.turnUsage.count', { count: formatTokens(total, t) })
  return (
    <DialogPill
      stat="usage"
      icon={icon}
      {...reading(totalText, cacheHitText)}
      title={t('stats.dialog.usageTitle')}
      titleValue={exactCount(total, t)}
    >
      {/* jscpd:ignore-start -- the session-total bucket rows deliberately mirror
          TurnUsagePanel's per-turn dl: same skin, different data contract (the
          buckets are always present here; per-turn fields are optional). A
          session that never wrote cache drops the row, as the per-turn panel
          drops its absent fields. */}
      <dl className={STAT_DIALOG_CLASSES.details} data-session-stats-usage>
        {cacheHit !== null && (
          <>
            <dt>{t('message.turnUsage.cacheHit')}</dt>
            <dd>{`${cacheHit}%`}</dd>
          </>
        )}
        <dt>{t('message.turnUsage.input')}</dt>
        <dd>{exactCount(usage.uncachedInputTokens, t)}</dd>
        <dt>{t('message.turnUsage.cacheRead')}</dt>
        <dd>{exactCount(usage.cacheReadTokens, t)}</dd>
        {usage.cacheWriteTokens !== 0 && (
          <>
            <dt>{t('message.turnUsage.cacheWrite')}</dt>
            <dd>{exactCount(usage.cacheWriteTokens, t)}</dd>
          </>
        )}
        <dt>{t('message.turnUsage.output')}</dt>
        <dd>{exactCount(usage.outputTokens, t)}</dd>
      </dl>
      {/* jscpd:ignore-end */}
    </DialogPill>
  )
})

/** Sum only Host-listed sessions with reported usage. Never open their logs to populate Settings. */
export function UsageSettings({ useSessions, t }: PropsRuntime<'settings.section'> & PropsLocale<'chat'>) {
  const { ids, byId } = useSessions(state => state)
  const totals: TokenUsageProjection = { uncachedInputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 }
  const rows = ids.flatMap((id) => {
    const session = byId[id]
    const usage = session?.projectionValues?.tokenUsage
    if (!session || !usage) return []
    const total = billedInputTokens(usage) + usage.outputTokens
    if (!total) return []
    totals.uncachedInputTokens += usage.uncachedInputTokens
    totals.outputTokens += usage.outputTokens
    totals.cacheReadTokens += usage.cacheReadTokens
    totals.cacheWriteTokens += usage.cacheWriteTokens
    return [{ id, title: session.displayTitle, total }]
  })
  const buckets = [
    [t('message.turnUsage.input'), totals.uncachedInputTokens],
    [t('message.turnUsage.cacheRead'), totals.cacheReadTokens],
    [t('message.turnUsage.cacheWrite'), totals.cacheWriteTokens],
    [t('message.turnUsage.output'), totals.outputTokens],
  ] as const
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <h2 className="m-0 text-2xl font-normal leading-8 text-foreground">{t('stats.dialog.usageTitle')}</h2>
      <div>
        <strong className="text-xl tabular-nums">{exactCount(billedInputTokens(totals) + totals.outputTokens, t)}</strong>
        <p className="mt-1 text-sm text-muted-foreground">{t('stats.sessions', { count: rows.length })}</p>
      </div>
      <dl className="m-0 grid grid-cols-2 gap-4 border-y border-border py-4 sm:grid-cols-4">
        {buckets.map(([label, count]) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="m-0 mt-1 text-sm tabular-nums">{exactCount(count, t)}</dd>
          </div>
        ))}
      </dl>
      <ul className="m-0 list-none divide-y divide-border p-0">
        {rows.sort((a, b) => b.total - a.total).map(row => (
          <li key={row.id} className="flex items-center justify-between gap-4 py-3 text-sm">
            <span className="truncate" title={row.title}>{row.title}</span>
            <span className="shrink-0 tabular-nums">{exactCount(row.total, t)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
