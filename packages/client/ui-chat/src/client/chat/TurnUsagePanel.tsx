/** Completed-Turn token usage action and its accounting details dialog. */

import { useCallback } from 'react'
import { Popover, PopoverAnchor, PopoverContent, preservePanelFocus, UiButton, IconDatabaseOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { TurnTokenUsage } from '../contract/chat-nodes.ts'
import type { ChatViewSlotProps } from '../contract/slots.ts'
import { formatCacheHitPercent, formatExactTokens, formatTokens } from './token-format.ts'
import { STAT_DIALOG_CLASSES, useStatDialog } from './stat-dialog.ts'

export interface TurnUsagePanelProps {
  usage: TurnTokenUsage
  /** The owning view's locale seat, passed down as a plain prop. */
  t: ChatViewSlotProps['t']
}

function formatCompactCount(value: number, t: ChatViewSlotProps['t']): string {
  return t('message.turnUsage.count', { count: formatTokens(value, t) })
}

function formatExactCount(value: number, t: ChatViewSlotProps['t']): string {
  return t('message.turnUsage.count', { count: formatExactTokens(value, t) })
}

/**
 * Turn-usage IconActions pill with a click-open Turn-usage details dialog.
 * @param props - Turn usage buckets and locale seat.
 * @returns The trigger and, while open, its portaled dialog anchored above the trigger.
 */
export function TurnUsagePanel({ usage, t }: TurnUsagePanelProps) {
  const { open, setOpen, rootRef, panelRef } = useStatDialog()

  const cacheHit = usage.cacheReadTokens === undefined
    ? null
    : formatCacheHitPercent(usage.cacheReadTokens, usage.totalTokens - usage.outputTokens, 1)
  const total = formatCompactCount(usage.totalTokens, t)
  const routes = usage.routes?.map(route => `${route.provider}/${route.model}`).join(', ') ?? ''

  const handleButtonClick = useCallback(() => { setOpen(!open) }, [setOpen, open])
  return (
    <span ref={rootRef} className="inline-flex items-center">
      <UiButton variant={open ? 'secondary' : 'ghost'} size="xs"
        type="button"
        className="gap-1 text-xs font-normal text-muted-foreground tabular-nums"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={handleButtonClick}
      >
        <IconDatabaseOutlineRegular />
        <span className="truncate">{t('message.turnUsage.consumed', { total })}</span>
      </UiButton>
      {open && <Popover open>
        <PopoverAnchor virtualRef={rootRef} />
        <PopoverContent side="top" align="start" sideOffset={6} collisionPadding={12}
          onOpenAutoFocus={preservePanelFocus} onCloseAutoFocus={preservePanelFocus} ref={panelRef}
          className={STAT_DIALOG_CLASSES.panel}
          role="dialog"
          aria-label={t('message.turnUsage.title')}
        >
          <div className={STAT_DIALOG_CLASSES.title}>
            <span className={STAT_DIALOG_CLASSES.titleLabel}>
              <IconDatabaseOutlineRegular />
              {t('message.turnUsage.title')}
            </span>
            <span className={STAT_DIALOG_CLASSES.titleValue}>{formatExactCount(usage.totalTokens, t)}</span>
          </div>
          <div className={STAT_DIALOG_CLASSES.titleRule} aria-hidden />
          <dl className={STAT_DIALOG_CLASSES.details} data-turn-usage-details>
            {routes !== '' && (
              <>
                <dt>{t('message.turnUsage.model')}</dt>
                <dd className={STAT_DIALOG_CLASSES.route}>{routes}</dd>
              </>
            )}
            {cacheHit !== null && (
              <>
                <dt>{t('message.turnUsage.cacheHit')}</dt>
                <dd>{`${cacheHit}%`}</dd>
              </>
            )}
            <dt>{t('message.turnUsage.input')}</dt>
            <dd>{formatExactCount(usage.uncachedInputTokens, t)}</dd>
            {usage.cacheReadTokens !== undefined && (
              <>
                <dt>{t('message.turnUsage.cacheRead')}</dt>
                <dd>{formatExactCount(usage.cacheReadTokens, t)}</dd>
              </>
            )}
            {usage.cacheWriteTokens !== undefined && (
              <>
                <dt>{t('message.turnUsage.cacheWrite')}</dt>
                <dd>{formatExactCount(usage.cacheWriteTokens, t)}</dd>
              </>
            )}
            <dt>{t('message.turnUsage.output')}</dt>
            <dd>
              {formatExactCount(usage.outputTokens, t)}
              {usage.reasoningTokens !== undefined && (
                <span className={STAT_DIALOG_CLASSES.reasoning}>
                  {t('message.turnUsage.reasoning', { tokens: formatExactCount(usage.reasoningTokens, t) })}
                </span>
              )}
            </dd>
          </dl>
        </PopoverContent>
      </Popover>}
    </span>
  )
}
