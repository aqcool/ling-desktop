/** Toolbar warning and non-modal details for the current preview’s missing fonts. */
import { useCallback, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import clsx from 'clsx'
import type { GlobalStandardProps, PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import {
  TooltipContent, TooltipTrigger, UiTooltip, Popover, PopoverAnchor, PopoverContent, preservePanelFocus,
  UiButton, IconCloseOutlineRegular, IconWarningTriangleOutlineRegular, useDismissOnOutsidePointer,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import common from '../TextPreview.styles.ts'
import css from './FontNotice.styles.ts'

/** Notice inputs supplied by the document owner and Office locale registration. */
export type FontNoticeProps = PropsLocale<'sidebarOffice'> & {
  readonly fonts: readonly string[]
  /** Portal that places the details in the application document's body. */
  readonly Portal: ReturnType<GlobalStandardProps['useDocumentPortal']>
}

/**
 * Show a warning while fonts are unavailable for the current preview.
 * @param props - missing font families, localized copy, and the document portal for the details.
 * @returns a warning button and its anchored details, or nothing when fonts are available.
 */
export function FontNotice({ fonts, t, Portal }: FontNoticeProps): ReactNode {
  const [expanded, setExpanded] = useState(false)
  const open = fonts.length > 0 && expanded
  const anchor = useRef<HTMLSpanElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const id = useId()
  useDismissOnOutsidePointer(anchor, open, () => { setExpanded(false) }, panel)
  const closeDetails = useCallback((): void => {
    setExpanded(false)
    anchor.current?.querySelector('button')?.focus()
  }, [])
  useLayoutEffect(() => {
    if (!open) return
    panel.current?.focus()
  }, [open])
  if (fonts.length === 0) return null
  const label = t('viewMissingFonts', { count: fonts.length })
  const buttonHandlers = { onClick: () => { setExpanded(value => !value) } }
  const popoverContentHandlers = {
    onKeyDown: (event) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeDetails() } },
    onBlur: (event) => {
      if (event.relatedTarget !== null && !event.currentTarget.contains(event.relatedTarget)
        && !anchor.current?.contains(event.relatedTarget)) setExpanded(false)
    },
  } satisfies React.ComponentProps<typeof PopoverContent>
  return <>
    <UiTooltip delayMs={500} disabled={open}>
      <TooltipTrigger asChild>
        <span ref={anchor} className={css.anchor} data-office-font-warning>
          <UiButton variant="ghost" size="icon-sm" type="button" className={clsx(common.tool, css.warning)} aria-label={label}
            aria-expanded={open} aria-controls={open ? id : undefined} aria-haspopup="dialog"
            {...buttonHandlers}>
            <IconWarningTriangleOutlineRegular />
          </UiButton>
        </span>
      </TooltipTrigger>
      <TooltipContent side="bottom" portal={false}>{label}</TooltipContent>
    </UiTooltip>
    {open && <Portal><Popover open>
      <PopoverAnchor virtualRef={anchor} />
      <PopoverContent side="bottom" align="end" sideOffset={6} collisionPadding={12}
        onOpenAutoFocus={preservePanelFocus} onCloseAutoFocus={preservePanelFocus} ref={panel} id={id} role="dialog" aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-description`} tabIndex={-1} className="z-[1100] w-[min(360px,calc(100vw-24px))] max-h-(--radix-popover-content-available-height) overflow-auto"
        {...popoverContentHandlers}>
        <div className={css.panelHeader}>
          <h3 id={`${id}-title`}>{t('missingFontsTitle')}</h3>
          <UiButton type="button" variant="ghost" size="icon-sm" aria-label={t('closeDetails')} onClick={closeDetails}><IconCloseOutlineRegular /></UiButton>
        </div>
        <p id={`${id}-description`} className={css.description}>{t('missingFontsDescription')}</p>
        <p className={css.count}>{t('missingFontsCount', { count: fonts.length })}</p>
        <ul className={css.fonts}>{fonts.map(font => <li key={font}>{font}</li>)}</ul>
      </PopoverContent>
    </Popover></Portal>}
  </>
}
