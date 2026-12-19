/** Shared ellipsis control for explicit context-menu targets. */
import { TooltipContent, TooltipTrigger, UiTooltip, UiButton, IconEllipsisOutlineRegular } from '@deepseek-ai/dsh-client-ui-components/client'
import type { FactoryComponentPropsOf } from '@deepseek-ai/dsh-client-ui-slots/client'
import { useId } from 'react'
import type { MouseEvent, PointerEvent } from 'react'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { ContextMenus, ContextMenuTarget, MenuPoint } from './types.ts'

/** Menu facts and the per-button toggle, bound by the factory registration. */
export interface ContextMenuButtonInjected {
  hooks: {
    /** Instance id of the element that opened the current popup; null when opened without one and after dismissal. */
    opener: ObservableSnapshot<string | null>
    registeredKinds: ContextMenus['registeredKinds']
  }
  /**
   * Close the popup this button opened, or open a new one for its target.
   * @param button - instance id of the activated button.
   * @param target - captured object.
   * @param point - viewport anchor below the button.
   */
  toggle: (button: string, target: ContextMenuTarget, point: MenuPoint) => void
}

/**
 * Render the menu trigger while its target kind has a registered contribution.
 * @param props - Localized owner data and framework-bound menu facts.
 * @returns An available target's menu trigger.
 */
export function ContextMenuButton({ target, label, size, opener, useOpener, useRegisteredKinds, toggle }: FactoryComponentPropsOf<'contextMenu.button'>) {
  const ownId = useId()
  const id = opener ?? ownId
  const expanded = useOpener(opener => opener === id)
  const available = useRegisteredKinds(kinds => kinds.includes(target.kind))
  if (!available) return null
  const attributes = {
    'data-context-menu-trigger': '',
    'aria-label': label,
    'aria-haspopup': 'menu' as const,
    'aria-expanded': expanded,
    onPointerDown: (event: PointerEvent<HTMLButtonElement>) => { event.stopPropagation() },
    onClick: (event: MouseEvent<HTMLButtonElement>) => {
      event.stopPropagation()
      event.currentTarget.focus({ preventScroll: true })
      const rect = event.currentTarget.getBoundingClientRect()
      toggle(id, target, { x: rect.left, y: rect.bottom })
    },
  }
  if (size !== 'sm') {
    return <UiButton variant="ghost" size="sm" {...attributes}
      className={size === 'row'
        ? 'flex-none inline-flex items-center justify-center size-6 -m-1 border-0 rounded-sm p-0 bg-transparent cursor-pointer text-muted-foreground [&>svg]:size-3.5 focus-visible:outline-offset-[-2px] hover:text-foreground'
        : undefined}
      type="button"><IconEllipsisOutlineRegular /></UiButton>
  }
  return <UiTooltip>
    <TooltipTrigger asChild>
      <UiButton type="button" variant="ghost" size="icon-sm" {...attributes} className="flex-none w-7 [&_svg]:size-[15px]"><IconEllipsisOutlineRegular /></UiButton>
    </TooltipTrigger>
    <TooltipContent side="bottom" portal align="end">{label}</TooltipContent>
  </UiTooltip>
}
