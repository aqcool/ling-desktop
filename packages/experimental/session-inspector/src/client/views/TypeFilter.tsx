/** Anchored type-filter editor with asynchronous suggestions and explicit confirmation. */

import { useCallback, useEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react'
import { UiButton, Command, CommandList, CommandGroup, CommandItem, CommandInput, Popover, PopoverAnchor, PopoverContent, preservePanelFocus } from '@deepseek-ai/dsh-client-ui-components/client'
import type { GlobalStandardProps, PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import css from './inspector.styles.ts'

/** The application-document portal a mounted Slot component receives from `useDocumentPortal()`. */
export type DocumentPortal = ReturnType<GlobalStandardProps['useDocumentPortal']>

/** Current confirmed query and an asynchronous candidate source. */
export type InspectorTypeFilterProps = PropsLocale<'session-inspector'> & {
  readonly value: string
  readonly suggest: (query: string) => Promise<readonly string[]>
  readonly apply: (query: string) => void
  /** Portal that places the editor in the application document's body. */
  readonly Portal: DocumentPortal
}

/**
 * Edit a type fragment without filtering until Enter, Apply, or a candidate is selected.
 * @param props - Confirmed query, candidate resolver, commit callback, localized copy, and the document portal for the editor.
 * @returns A header button and its portaled editor; stale responses cannot replace newer suggestions.
 */
export function TypeFilter({ value, suggest, apply, t, Portal }: InspectorTypeFilterProps) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(value)
  const [active, setActive] = useState(-1)
  const [result, setResult] = useState<{ query: string; items: readonly string[]; error?: string }>()
  const anchor = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const close = useCallback((restoreFocus: boolean) => {
    setOpen(false)
    if (restoreFocus) anchor.current?.focus({ preventScroll: true })
  }, [])
  const commit = (query: string): void => { apply(query); close(true) }
  useEffect(() => {
    if (!open) return
    input.current?.focus({ preventScroll: true })
    input.current?.select()
  }, [open])
  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent): void => {
      // Besides nodes, the listening window itself can be the target, and `contains` accepts only nodes.
      if (event.target === event.currentTarget) return
      const target = event.target as Node
      if (!panel.current?.contains(target) && !anchor.current?.contains(target)) close(false)
    }
    const blur = (): void => { close(false) }
    window.addEventListener('pointerdown', outside, true)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('pointerdown', outside, true)
      window.removeEventListener('blur', blur)
    }
  }, [open, close])
  useEffect(() => {
    if (!open) return
    let current = true
    setResult(undefined)
    setActive(-1)
    void Promise.resolve().then(() => suggest(draft)).then((items) => {
      if (current) setResult({ query: draft, items })
    }, (error: unknown) => {
      if (current) setResult({ query: draft, items: [], error: error instanceof Error ? error.message : String(error) })
    })
    return () => { current = false }
  }, [open, draft, suggest])
  const current = result?.query === draft ? result : undefined
  const items = current?.items ?? []
  const selected = active >= 0 && active < items.length ? active : -1
  useEffect(() => {
    if (selected >= 0) panel.current?.querySelectorAll<HTMLElement>('[role="option"]')[selected]?.scrollIntoView({ block: 'nearest' })
  }, [selected])
  const dismissOnEscape = useCallback((event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true) }
  }, [close])
  const dismissOnBlur = useCallback((event: FocusEvent<HTMLDivElement>): void => {
    if (event.relatedTarget !== null && !event.currentTarget.contains(event.relatedTarget)
      && !anchor.current?.contains(event.relatedTarget)) close(false)
  }, [close])
  const titleHandlers = {
    onClick: () => {
      if (open) { close(true); return }
      setDraft(value); setResult(undefined); setActive(-1); setOpen(true)
    },
  } satisfies React.ComponentProps<typeof UiButton>
  const inputHandlers = {
    onValueChange: (query) => { setDraft(query); setActive(-1) },
    onKeyDown: (event) => {
      // oxlint-disable-next-line typescript/no-deprecated -- Safari reports IME confirmation with 229 after isComposing clears.
      if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        setActive(items.length === 0 ? -1 : selected < 0 ? event.key === 'ArrowDown' ? 0 : items.length - 1
          : (selected + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length)
      } else if (event.key === 'Enter') {
        event.preventDefault()
        commit(items[selected] ?? draft)
      }
    },
  } satisfies React.ComponentProps<typeof CommandInput>
  const buttonHandlers = { onClick: () => { setDraft(''); setActive(-1); input.current?.focus() } } satisfies React.ComponentProps<typeof UiButton>
  const buttonHandlers2 = { onClick: () => { close(true) } } satisfies React.ComponentProps<typeof UiButton>
  const buttonHandlers3 = { onClick: () => { commit(draft) } } satisfies React.ComponentProps<typeof UiButton>
  return <Popover open={open}>
    <PopoverAnchor asChild><UiButton variant="ghost" size="sm" ref={anchor} type="button" className={css.typeFilterButton} aria-label={t('filter.title')}
      title={value === '' ? t('filter.title') : `${t('filter.title')}: *${value}*`}
      aria-haspopup="dialog" aria-expanded={open} aria-pressed={value !== ''}
      {...titleHandlers}>
      <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true">
        <path d="M2 3h12L9.5 8v5l-3-1.5V8L2 3Z" />
      </svg>
    </UiButton></PopoverAnchor>
    {open && <Portal><PopoverContent portal={false} ref={panel} align="start" collisionPadding={12}
      aria-label={t('filter.title')} onCloseAutoFocus={preservePanelFocus} onKeyDown={dismissOnEscape} onBlur={dismissOnBlur}>
      <Command label={t('filter.input')} value={String(selected)} shouldFilter={false} disablePointerSelection vimBindings={false}>
        <CommandInput ref={input} value={draft} aria-label={t('filter.input')}
          placeholder={t('filter.placeholder')} {...inputHandlers} />
        <div className={css.typeFilterHelp}>{t('filter.help')}</div>
        <CommandList label={t('filter.candidates')} aria-busy={current === undefined} className="max-h-[180px]">
          <CommandGroup>
            {items.map((type, index) => {
              const commandItemHandlers = {
                onPointerDown: (event) => { event.preventDefault() },
                onSelect: () => { commit(type) },
              } satisfies React.ComponentProps<typeof CommandItem>
              return (
                <CommandItem key={type} value={String(index)} title={type}
                  {...commandItemHandlers}>{type}</CommandItem>
              )
            })}
          </CommandGroup>
        </CommandList>
      </Command>
      {current === undefined && <div role="status">{t('filter.loading')}</div>}
      {current?.error !== undefined ? <div role="alert">{t('filter.failed')} {current.error}</div>
        : current !== undefined && items.length === 0 && <div role="status">{t('filter.noCandidates')}</div>}
      <div className={css.typeFilterActions}>
        <UiButton variant="ghost" size="sm" type="button" {...buttonHandlers}>{t('filter.clear')}</UiButton>
        <UiButton variant="ghost" size="sm" type="button" {...buttonHandlers2}>{t('filter.cancel')}</UiButton>
        <UiButton variant="ghost" size="sm" type="button" {...buttonHandlers3}>{t('filter.apply')}</UiButton>
      </div>
    </PopoverContent></Portal>}
  </Popover>
}
