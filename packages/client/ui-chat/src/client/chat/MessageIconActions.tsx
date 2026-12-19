// Shared IconActions chrome for user and assistant messages: copy
// live, optional branch wiring, and an optional date-aware clock.

import { useId, type ReactNode } from 'react'
import {
  TooltipContent, TooltipTrigger, UiTooltip, UiButton, MessageFooter, IconBranchOutlineRegular, IconCheckOutlineRegular,
  IconCopyOutlineRegular, useClipboardCopy,
} from '@deepseek-ai/dsh-client-ui-components/client'
import type { ChatViewSlotProps } from '../contract/slots.ts'
import { formatMessageClock } from './message-chrome.ts'
import { useCalendarDay } from './use-calendar-day.ts'

const ACTION_BTN = 'aria-disabled:cursor-not-allowed aria-disabled:opacity-40'

export interface MessageIconActionsProps {
  /** Plain text the copy action writes. */
  text: string
  /** Unix epoch ms for the clock label; omitted for transient messages. */
  time?: number | undefined
  /** Clock before icons (user) or after (assistant). */
  clock: 'start' | 'end'
  /** Fork the session at this message; omission hides the branch action. */
  onBranch?: (() => void) | undefined
  /** The message is not a completed transcript tail, so branch stays visible but unavailable. */
  branchUnavailable?: boolean | undefined
  /** Parent layout class composed onto the actions row. */
  className?: string | undefined
  /**
   * Slot-rendered actions owned by independent plugins, placed between the
   * built-in copy and branch controls.
   */
  extraActions?: ReactNode
  /**
   * Icon-row Turn-usage trigger (the TurnUsagePanel pill), seated after the
   * branch control at the end of the icon cluster.
   */
  usageAction?: ReactNode
  /** The owning view's locale seat, passed down as a plain prop. */
  t: ChatViewSlotProps['t']
}

/**
 * Copy / branch (/ clock) IconActions row shared by user and assistant chrome.
 * @param props - Copy text, event time, clock side, branch callback, className.
 * @returns The actions row element.
 */
export function MessageIconActions({
  text, time, clock, onBranch, branchUnavailable = false, className,
  extraActions, usageAction, t,
}: MessageIconActionsProps) {
  const day = useCalendarDay()
  const reasonId = useId()
  const { copied, onCopy } = useClipboardCopy(text)
  const alignment = clock === 'start'
    ? '-mr-1.5 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/user:opacity-100 [@media(hover:hover)]:focus-within:opacity-100'
    : '-ml-1.5 mt-1.5'
  const clockEl = time === undefined ? null : (
    <span className={clock === 'start' ? 'mr-1.5 text-xs tabular-nums text-muted-foreground' : 'ml-1.5 text-xs tabular-nums text-muted-foreground'}>
      {formatMessageClock(time, t, day)}
    </span>
  )
  return (
    <MessageFooter className={`gap-0.5 px-0 ${alignment} ${className ?? ''}`} data-clock={clock}>
      {clock === 'start' ? clockEl : null}
      <UiTooltip>
        <TooltipTrigger asChild>
          <UiButton variant="ghost" size="icon-xs" type="button" className={ACTION_BTN} aria-label={copied ? t('copied') : t('copy')} onClick={onCopy}>
            <span aria-hidden className="relative grid size-3.5 place-items-center">
              <IconCopyOutlineRegular className={`absolute transition-[opacity,filter] duration-150 motion-reduce:transition-none ${copied ? 'opacity-0 blur-[2px]' : 'opacity-100'}`} />
              <IconCheckOutlineRegular className={`absolute text-foreground transition-[opacity,filter] duration-150 motion-reduce:transition-none ${copied ? 'opacity-100' : 'opacity-0 blur-[2px]'}`} />
            </span>
          </UiButton>
        </TooltipTrigger>
        <TooltipContent side="bottom" portal={false}>{copied ? t('copied') : t('copy')}</TooltipContent>
      </UiTooltip>
      {extraActions}
      {onBranch !== undefined && (
        <UiTooltip openOnClick={branchUnavailable}>
          <TooltipTrigger asChild>
            {/* Native disabled buttons do not deliver the hover/focus events Tooltip needs. */}
            <UiButton variant="ghost" size="icon-xs"
              type="button"
              className={ACTION_BTN}
              aria-label={t('message.branch')}
              aria-disabled={branchUnavailable || undefined}
              aria-describedby={branchUnavailable ? reasonId : undefined}
              data-unavailable={branchUnavailable || undefined}
              onClick={branchUnavailable ? undefined : onBranch}
            >
              <IconBranchOutlineRegular />
            </UiButton>
          </TooltipTrigger>
          <TooltipContent side="bottom" portal={false}>{branchUnavailable ? t('message.branchUnavailable') : t('message.branch')}</TooltipContent>
        </UiTooltip>
      )}
      {onBranch !== undefined && branchUnavailable && (
        <span id={reasonId} className="sr-only">{t('message.branchUnavailable')}</span>
      )}
      {clock === 'end'
        ? <span className="ml-1 inline-flex items-center gap-1.5">{usageAction}{clockEl}</span>
        : usageAction}
    </MessageFooter>
  )
}
