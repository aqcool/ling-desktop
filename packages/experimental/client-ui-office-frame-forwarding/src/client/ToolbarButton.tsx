/** Compact command buttons of the native Office view. */
import { useCallback, type MouseEvent, type ReactNode } from 'react'
import {
  TooltipContent, UiButton, TooltipTrigger, UiTooltip, IconChevronLeftOutlineRegular, IconChevronRightOutlineRegular,
  IconCloseOutlineRegular, IconPauseOutlineRegular, IconPlayOutlineRegular, IconRefreshOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-components/client'
import type { OfficeKey } from './locales.ts'
import css from './Editor.styles.ts'

const icons = {
  play: IconPlayOutlineRegular, stop: IconCloseOutlineRegular, previous: IconChevronLeftOutlineRegular,
  next: IconChevronRightOutlineRegular, pause: IconPauseOutlineRegular, resume: IconPlayOutlineRegular,
  retry: IconRefreshOutlineRegular, reconnect: IconRefreshOutlineRegular,
} satisfies Partial<Record<OfficeKey, typeof IconPlayOutlineRegular>>
/** Commands available in the Office view's controls. */
export type OfficeAction = keyof typeof icons
const labeled = new Set<OfficeAction>(['play', 'stop', 'retry', 'reconnect'])

/**
 * Keep focus while invoking a command; tooltip anchors also work for disabled controls.
 * @param props - Command, localized name, command state, and activation callback.
 * @returns An accessible, compact command button with a portaled tooltip.
 */
export function ToolbarButton({ action, label, disabled, active, onClick }: {
  action: OfficeAction
  label: string
  disabled: boolean
  active?: boolean | undefined
  onClick: () => void
}): ReactNode {
  const Icon = icons[action], text = labeled.has(action)
  const keepFocus = useCallback((event: MouseEvent<HTMLButtonElement>): void => { event.preventDefault() }, [])
  return (
    <UiTooltip>
      <TooltipTrigger asChild>
        <span className={css.toolAnchor}>
          <UiButton type="button" variant="ghost" size="sm"
            className={text ? css.toolButton : `${css.toolButton} ${css.iconButton}`}
            disabled={disabled}
            aria-label={label}
            aria-pressed={active}
            onMouseDown={keepFocus}
            onClick={onClick}><Icon size={16} />
            {text ? label : null}
          </UiButton>
        </span>
      </TooltipTrigger>
      <TooltipContent side="bottom" portal>{label}</TooltipContent>
    </UiTooltip>
  )
}
