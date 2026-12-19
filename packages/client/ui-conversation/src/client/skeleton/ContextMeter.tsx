/** Ring in the composer toolbar. Keep the reading and breakdown in the tooltip and popover. */
import type { UseProjection } from '@deepseek-ai/dsh-api-session-controller/client'
import type {} from '@deepseek-ai/dsh-token-meter/client'
import {
  Popover, PopoverContent, PopoverTrigger, TooltipContent, TooltipTrigger, UiButton, UiTooltip,
} from '@deepseek-ai/dsh-client-ui-components/client'
import type { ComposerBarProps } from '../contract/slots.ts'
import { contextOccupancy } from '../context-occupancy.ts'

const ROWS = [
  { key: 'systemTokens', label: 'context.system', color: 'bg-chart-2' },
  { key: 'toolsTokens', label: 'context.tools', color: 'bg-chart-3' },
  { key: 'messageTokens', label: 'context.messages', color: 'bg-chart-1' },
] as const

export interface ContextMeterProps {
  useProjection: UseProjection
  t: ComposerBarProps['t']
  Portal?: ReturnType<ComposerBarProps['useDocumentPortal']>
}

function formatTokens(value: number, t: ComposerBarProps['t']): string {
  if (value < 1_000) return String(value)
  const scaled = value / (value < 1_000_000 ? 1_000 : 1_000_000)
  return t(value < 1_000_000 ? 'number.thousand' : 'number.million', {
    value: String(scaled >= 100 ? Math.round(scaled) : Math.round(scaled * 10) / 10),
  })
}

export function ContextMeter({ useProjection, t }: ContextMeterProps) {
  const pressure = useProjection('contextPressure')
  const breakdown = useProjection('contextBreakdown')
  const context = contextOccupancy(pressure)
  if (context === null || context.contextWindow <= 0) return null

  const { percent, usedTokens, contextWindow } = context
  const reading = t('context.aria', { percent: `${percent}%` })
  const [before, after] = t('context.aria', { percent: '\u0000' }).split('\u0000').map(part => part.trim())
  // Only the proportions are estimated. The ring and full bar use the projected occupancy.
  const total = breakdown === undefined ? 0 : breakdown.systemTokens + breakdown.toolsTokens + breakdown.messageTokens
  const parts = breakdown === undefined || total === 0
    ? [{ key: 'total', color: 'bg-chart-1', width: percent }]
    : ROWS.map(row => ({ ...row, width: percent * breakdown[row.key] / total }))

  return (
    <span className="inline-flex shrink-0" data-composer-stat="context">
      <Popover>
        <UiTooltip delayMs={200}>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>
              <UiButton type="button" variant="ghost" size="icon-sm" aria-label={reading}
                className="text-muted-foreground aria-expanded:bg-accent">
                <svg className="size-4" viewBox="0 0 16 16" fill="none" strokeWidth="2" aria-hidden="true">
                  <circle className="stroke-border" cx="8" cy="8" r="6" />
                  <circle className="stroke-foreground" cx="8" cy="8" r="6" pathLength="100"
                    strokeDasharray={`${percent} 100`} transform="rotate(-90 8 8)" />
                </svg>
              </UiButton>
            </PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent side="top" portal>{reading}</TooltipContent>
        </UiTooltip>
        <PopoverContent side="top" collisionPadding={12} aria-label={t('context.used')} className="space-y-3 text-xs tabular-nums">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex gap-1 font-medium">
              {before && <span>{before}</span>}
              <span>{percent}%</span>
              {after && <span>{after}</span>}
            </span>
            <span className="text-muted-foreground">~{formatTokens(usedTokens, t)} / {formatTokens(contextWindow, t)}</span>
          </div>
          <div className="flex h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
            {parts.map(part => part.width > 0 && (
              <div key={part.key} data-slot="ai-context-meter-segment" className={part.color} style={{ width: `${part.width}%` }} />
            ))}
          </div>
          {breakdown !== undefined && total > 0 && ROWS.map(row => (
            <div className="flex items-center gap-2" key={row.key}>
              <span className={`size-2 rounded-full ${row.color}`} />
              <span>{t(row.label)}</span>
              <span className="ml-auto text-muted-foreground">~{formatTokens(breakdown[row.key], t)}</span>
            </div>
          ))}
        </PopoverContent>
      </Popover>
    </span>
  )
}
