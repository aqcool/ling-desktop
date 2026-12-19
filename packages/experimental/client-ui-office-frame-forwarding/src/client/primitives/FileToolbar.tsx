/** Icon action matching the document toolbar's file controls. */
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { TooltipContent, UiButton, TooltipTrigger, UiTooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import css from './FileToolbar.styles.ts'

/**
 * Render one icon action in the shared file toolbar.
 * @param props - Icon, localized label, shortcut keys, and native button attributes.
 * @returns a consistently sized file-toolbar action.
 */
export function FileToolbarButton({ icon, label, shortcutKeys, ...attributes }: {
  icon: ReactNode
  label: string
  shortcutKeys?: readonly string[] | undefined
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'className'>): ReactNode {
  return <UiTooltip delayMs={500}>
    <TooltipTrigger asChild>
      <UiButton variant="ghost" size="sm" {...attributes} type="button" className={css.button} aria-label={label}>{icon}</UiButton>
    </TooltipTrigger>
    <TooltipContent side="bottom" portal={false} shortcutKeys={shortcutKeys}>{label}</TooltipContent>
  </UiTooltip>
}
