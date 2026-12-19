/**
 * Language preference row registered into the General section item slot
 * (figma 501:30011 'Setting-Cell'): title + selector pill opening the locale
 * menu. Registered by this package — the locale feature owns its own
 * settings surface.
 */
import { useCallback, useState } from 'react'
import type { PropsLocale, PropsRuntime, PropsStore } from '@deepseek-ai/dsh-client-ui-slots/client'
import { MenuNavigation, DropdownMenu, UiButton, IconChevronDownOutlineRegular, DropdownMenuContent, DropdownMenuTrigger } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type { createLanguageRowStore } from './settings-store.ts'

/** Injected business face: the preference write (t rides the standard locale seat). */
export interface LanguageRowInjected {
  /** Switch the active locale (a registered locale id). */
  setLocale: (id: string) => void
}

/** Full component props: runtime share + store share + locale seat + injected face. */
export type LanguageRowComponentProps =
  PropsRuntime<'settings.general.item'> & PropsStore<ReturnType<typeof createLanguageRowStore>>
  & PropsLocale<'settings.locale'> & LanguageRowInjected

/**
 * Render the Language row.
 * @param props - composed slot props.
 * @returns the row element tree.
 */
export function LanguageRow({ t, setLocale, useStore }: LanguageRowComponentProps) {
  const active = useStore(s => s.active)
  const options = useStore(s => s.options)
  const [open, setOpen] = useState(false)
  const activeLabel = options.find(o => o.id === active)?.label ?? active
  const closeMenu = useCallback(() => { setOpen(false) }, [])
  const selectLocale = useCallback((id: string) => {
    setLocale(id)
    setOpen(false)
  }, [setLocale])

  const buttonHandlers = { onClick: () => { setOpen(v => !v) } }
  return (
    <div className="@container flex items-center gap-2 py-3">
      <div className="flex-1 min-w-0 flex flex-col gap-1 pr-4">
        <div className="text-sm font-medium leading-5 text-foreground">{t('language.title')}</div>
      </div>
      <DropdownMenu open={open} modal={false}>
        <MenuNavigation
          open={open}
          onClose={closeMenu}
          items={options.map(o => ({ id: o.id, label: o.label }))}
          selectedId={active}
          onSelect={selectLocale}
          align="end"
          portal
          anchor={(
            <UiButton variant="outline" size="sm"
              type="button"
              className="box-border inline-flex items-center justify-between gap-2 w-[min(192px,55cqi)] min-w-0 min-h-8 py-1 px-3 leading-5.5 text-left [overflow-wrap:anywhere] font-normal"
              aria-haspopup="menu"
              aria-expanded={open}
              {...buttonHandlers}
            >
              {activeLabel}
              <IconChevronDownOutlineRegular className="flex-none text-muted-foreground" />
            </UiButton>
          )} >
          {({ anchor, anchorProps, triggerProps, content }) => (
            <span {...anchorProps}>
              {anchor}
              {triggerProps !== undefined && <DropdownMenuTrigger asChild><span {...triggerProps} /></DropdownMenuTrigger>}
              {content !== undefined && <DropdownMenuContent {...content} />}
            </span>
          )}
        </MenuNavigation>
      </DropdownMenu>
    </div>
  )
}
