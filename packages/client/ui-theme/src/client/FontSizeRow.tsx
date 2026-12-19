/** Font-size stepper for conversation, code and terminal text in Appearance. */
import { useCallback } from 'react'
import { UiButton,
  IconChevronDownOutlineRegular, IconChevronUpOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { GlobalStandardProps, PropsLocale, PropsStore } from '@deepseek-ai/dsh-client-ui-slots/client'
import { FONT_SIZE_SPECS, type FontRole } from '../theme-settings.ts'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type { createAppearanceRowStore } from './settings-store.ts'

/** Injected business face: the row's font role and its write (t rides the standard locale seat). */
export interface FontSizeRowInjected {
  /** Font role this row edits. */
  role: FontRole
  /** Change this role's font size (integer px within its FONT_SIZE_SPECS range). */
  setFontSize: (px: number) => void
}

/** Full component props: runtime share + store share + locale seat + injected face. */
export type FontSizeRowComponentProps =
  GlobalStandardProps & PropsStore<ReturnType<typeof createAppearanceRowStore>>
  & PropsLocale<'settings.theme'> & FontSizeRowInjected & {
    /** Disclosure button after the unit label; the font settings group passes it for the text row. */
    expander?: FontSizeRowExpander | undefined
  }

/** Controlled disclosure state for the button that expands more font settings. */
export interface FontSizeRowExpander {
  /** Whether the controlled region is shown. */
  open: boolean
  /** Id of the controlled region. */
  controls: string
  /** Toggle the region. */
  onToggle: () => void
}

/**
 * Render the font-size row.
 * @param props - composed slot props.
 * @returns the row element tree.
 */
export function FontSizeRow({ t, role, setFontSize, useStore, expander }: FontSizeRowComponentProps) {
  const fontSize = useStore(s => s.fontSizes[role])
  const { min, max } = FONT_SIZE_SPECS[role]
  const handleButtonClick = useCallback(() => { setFontSize(fontSize + 1) }, [setFontSize, fontSize])
  const buttonHandlers = { onClick: () => { setFontSize(fontSize - 1) } }
  return (
    <div className="flex items-center gap-2 border-b border-border py-3">
      <div className="flex-1 min-w-0 flex flex-col gap-1 pr-12 max-[767px]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:pr-4">
        <div className="text-sm font-medium leading-5 text-foreground">{t(`fontSize.${role}.title`)}</div>
        <div className="text-[13px] leading-5 text-muted-foreground">{t(`fontSize.${role}.description`)}</div>
      </div>
      <div className="inline-flex items-center gap-2">
        <div className="group/stepper relative inline-flex items-center justify-center min-w-[72px] h-8 box-border border border-solid border-border rounded-sm bg-transparent">
          <span className="min-w-[18px] text-center text-[var(--ui-font-size,14px)] leading-5.5 tabular-nums text-foreground">{fontSize}</span>
          <span className="absolute right-2 flex flex-col gap-0.5 opacity-0 group-hover/stepper:opacity-100 group-focus-within/stepper:opacity-100 [@media(hover:none)]:opacity-100">
            <UiButton variant="ghost" size="icon-sm"
              type="button"
              className="h-3 w-[17px] p-0 disabled:cursor-default"
              aria-label={t(`fontSize.${role}.increase`)}
              disabled={fontSize >= max}
              onClick={handleButtonClick}
            >
              <IconChevronUpOutlineRegular className="size-2.5" />
            </UiButton>
            <UiButton variant="ghost" size="icon-sm"
              type="button"
              className="h-3 w-[17px] p-0 disabled:cursor-default"
              aria-label={t(`fontSize.${role}.decrease`)}
              disabled={fontSize <= min}
              {...buttonHandlers}
            >
              <IconChevronDownOutlineRegular className="size-2.5" />
            </UiButton>
          </span>
        </div>
        <span className="text-[var(--ui-font-size,14px)] leading-5.5 text-muted-foreground">{t('fontSize.unit')}</span>
        {expander !== undefined && (
          <UiButton variant="ghost" size="icon-xs"
            type="button"
            className="inline-flex items-center justify-center [&_svg]:transition-transform [&_svg]:duration-[150ms] [&_svg]:ease-[var(--ease-in-out)] aria-expanded:[&_svg]:rotate-180"
            aria-label={t('fontSize.more')}
            title={t('fontSize.more')}
            aria-expanded={expander.open}
            aria-controls={expander.controls}
            onClick={expander.onToggle}
          >
            <IconChevronDownOutlineRegular size={12} />
          </UiButton>
        )}
      </div>
    </div>
  )
}
