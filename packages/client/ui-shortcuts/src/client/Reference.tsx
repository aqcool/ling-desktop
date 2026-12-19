/** Searchable editable shortcut reference. */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  DialogFooter, DialogHeader, DialogDescription, DialogContent, Dialog, DialogTitle,
  UiButton, InputGroup, InputGroupAddon, InputGroupInput, IconCloseOutlineRegular,
  IconRefreshOutlineRegular, ShortcutKeys, Toast,
  focusWithoutRing, isBehindModal,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import { TextSearchIndex } from '@deepseek-ai/dsh-util-text-search'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ObservableSnapshot, PropsStore } from '@deepseek-ai/dsh-client-store'
import type { ShortcutCatalogEntry, ShortcutPlatform, Shortcuts } from '@deepseek-ai/dsh-client-shortcuts/client'
import { ShortcutEditor } from './Editor.tsx'
import { ShortcutIcon } from './Icons.tsx'
import { shortcutFailure, shortcutReadFailure } from './feedback.ts'
import type { createShortcutsStore } from './store.ts'

/** Catalog and device labels delivered through renderer-bound hooks. */
export interface ReferenceInjected {
  platform: ShortcutPlatform
  runtime: Shortcuts['runtime']
  edit: Shortcuts['edit']
  recording: Shortcuts['recording']
  describeBinding: Shortcuts['describeBinding']
  hooks: { catalog: ObservableSnapshot<readonly ShortcutCatalogEntry[]>; config: Shortcuts['config']; fixedCatalog: Shortcuts['fixedCatalog'] }
}
type Store = PropsStore<ReturnType<typeof createShortcutsStore>>
type Locale = PropsLocale<'shortcuts'>

/** Core reference positions are independent of labels and plugin registration order. */
const coreActionOrder = new Map<string, number>([
  'shortcuts.open',
  'session.new',
  'sidebar.left.toggle',
  'session.search',
  'workspace.add',
  'session.rename',
  'session.fork',
  'session.archive',
  'settings.open',
  'fontSize.increase',
  'fontSize.decrease',
  'workspace.openLocal',
  'sidebar.right.toggle',
  'workspace.files',
  'browser.new',
  'terminal.new',
  'terminal.toggle',
  'pane.split',
  'pane.fullscreen.toggle',
  'page.refresh',
  'page.close',
].map((id, index) => [id, index]))

/**
 * Render core actions in product order, then other commands by ID within each group. Search relevance takes precedence.
 * @param props - root store, effective catalog, and localized copy.
 * @returns The standalone settings editor or the shortcut reference dialog.
 */
export function ShortcutReference(props:
  (PropsRuntime<'shell.overlay'> | PropsRuntime<'settings.section'>) & Store & Locale & InjectFace<ReferenceInjected>) {
  const { useStore, actions, useCatalog, useConfig, useFixedCatalog, platform, runtime, edit, recording, describeBinding, t } = props
  const inline = 'close' in props
  const { open: visible, query, focusRequest } = useStore(state => state)
  const open = inline || visible
  const catalog = useCatalog(value => value)
  const config = useConfig(value => value)
  const fixedCatalog = useFixedCatalog(value => value)
  const [target, setTarget] = useState<ShortcutCatalogEntry | null>(null)
  const [resetRevision, setResetRevision] = useState<typeof config.revision | null>(null)
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState<{ text: string; error: boolean; seq: number } | null>(null)
  const mounted = useRef(true)
  const search = useRef<HTMLInputElement>(null)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  const dismissToast = useCallback(() => { setToast(null) }, [])
  const notify = useCallback((text: string, error = false): void => {
    setToast((previous) => {
      if (error && previous?.error && previous.text === text) return previous
      return { text, error, seq: (previous?.seq ?? 0) + 1 }
    })
  }, [])
  useEffect(() => {
    if (open && config.status === 'unreadable') notify(shortcutReadFailure(config, runtime, t), true)
  }, [open, config, runtime, notify, t])
  const closeEditor = useCallback((): void => {
    setTarget(null)
    const dialog = search.current?.closest<HTMLElement>('[role="dialog"]')
    /* v8 ignore next -- Editor callbacks run while its reference dialog and search input are mounted. */
    if (dialog != null) focusWithoutRing(dialog, { preventScroll: true })
  }, [])
  const closeReference = useCallback((): void => {
    if (busy) return
    /* v8 ignore next -- The confirmation modal blocks the reference's close control. */
    if (resetRevision !== null) setResetRevision(null)
    else if (target !== null) closeEditor()
    else actions.close()
  }, [actions, busy, closeEditor, resetRevision, target])
  useEffect(() => { if (!open) setResetRevision(null) }, [open])
  const persist = useCallback<typeof edit>(async (...args) => {
    setBusy(true)
    const result = await edit(...args)
    if (mounted.current) setBusy(false)
    return result
  }, [edit])
  const resetAll = useCallback(async (): Promise<void> => {
    /* v8 ignore next -- The reset control is accessible only while its confirmation is open. */
    if (resetRevision === null) return
    const result = await persist({ type: 'reset-all' }, resetRevision)
    if (!mounted.current) return
    if (result.status === 'saved' || result.status === 'stale') setResetRevision(null)
    notify(result.status === 'saved' ? t('reset-saved')
      : result.status === 'write-failed' ? t('reset-failed') : shortcutFailure(result, catalog, t, runtime), result.status !== 'saved')
  }, [catalog, notify, persist, resetRevision, runtime, t])
  const closeResetConfirmation = useCallback((): void => {
    if (!busy) setResetRevision(null)
  }, [busy])
  const cancelReset = useCallback((): void => { setResetRevision(null) }, [])
  const confirmReset = useCallback((): void => { void resetAll() }, [resetAll])
  const editorProps = { useCatalog, useConfig, useFixedCatalog, platform, runtime, edit: persist, recording, describeBinding, t,
    onClose: closeEditor,
    onSaved: () => { notify(t('saved')); closeEditor() },
    onError: (message: string) => { notify(message, true) } }
  useLayoutEffect(() => {
    const input = search.current
    if (open && input !== null && !isBehindModal(input)) focusWithoutRing(input)
  }, [open, focusRequest])
  // Stop stays after the other fixed input actions.
  const entryIndex = useMemo(() => new TextSearchIndex([
    ...catalog.map(row => ({
      ...row,
      names: [...row.aliases, row.keys.filter(key => key !== '+').join('+'), row.keys.filter(key => key !== '+').join(''), row.aria ?? '', row.aria?.replace('Meta', 'Cmd') ?? ''],
      group: 'application' as const,
    })),
    ...fixedCatalog.map(row => ({ ...row, names: [row.id, row.keys.join(' ')] })),
  ].sort((left, right) => Number(left.id === 'response.stop') - Number(right.id === 'response.stop')
    || (coreActionOrder.get(left.id) ?? coreActionOrder.size) - (coreActionOrder.get(right.id) ?? coreActionOrder.size)
    || Number(left.id > right.id) - Number(left.id < right.id)), row => ({ fuzzy: [row.label, ...row.names] })), [catalog, fixedCatalog])
  const matches = entryIndex.search(query)
  const modifiedCount = Object.keys(config.document.profiles[`${runtime}:${platform}`] ?? {}).length
  useLayoutEffect(() => {
    const input = search.current
    if (open && resetRevision === null && modifiedCount === 0 && document.activeElement === document.body && input !== null) {
      focusWithoutRing(input)
    }
  }, [open, resetRevision, modifiedCount])
  const searchHandlers = {
    onChange: (event) => { actions.search(event.target.value) },
  } satisfies React.ComponentProps<typeof InputGroupInput>
  const buttonHandlers = { onClick: () => { actions.search(''); search.current?.focus() } }
  const buttonHandlers2 = {
    onClick: (event) => { event.currentTarget.focus(); setTarget(null); setResetRevision(config.revision) },
  } satisfies React.ComponentProps<typeof UiButton>
  const content = (
    <div className={inline ? 'flex min-w-0 flex-col gap-5' : 'flex flex-col flex-1 min-h-0'} onPointerDownCapture={(event) => {
      // A text target has no `closest`, so it keeps the editor open like a control does.
      if (target === null || busy
        || (event.target as Partial<Element>).closest?.('button, input, a, [contenteditable="true"], [role="group"]') !== null) return
      event.preventDefault()
      closeEditor()
    }}>
      {inline ? <h2 className="m-0 text-2xl font-normal leading-8 text-foreground">{t('settings')}</h2> : (
        <header className="relative flex-[0_0_46px] pt-[22px] pr-[54px] pb-0 pl-6 box-border">
          <h2 className="m-0 text-foreground text-base leading-6 font-medium">{t('title')}</h2>
          <UiButton variant="ghost" size="icon-sm" type="button" className="absolute top-5 right-[14px] inline-flex items-center justify-center" aria-label={t('close')} disabled={busy} onClick={closeReference}>
            <IconCloseOutlineRegular size={14} />
          </UiButton>
        </header>)}
      <div className={inline ? 'flex min-w-0 items-center' : 'box-border flex-[0_0_60px] flex items-center pt-[14px] px-5 pb-2.5'}>
        <InputGroup role="search" aria-label={t('search')}>
          <InputGroupAddon>
            <svg className="flex-none text-muted-foreground" width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <path d="M10.28 5.86536C10.28 3.41381 8.29245 1.42644 5.84094 1.42627C3.38929 1.42627 1.40186 3.4137 1.40186 5.86536C1.40203 8.31686 3.38939 10.3044 5.84094 10.3044C8.29234 10.3043 10.2799 8.31676 10.28 5.86536ZM11.4174 5.86536C11.4172 8.94498 8.92057 11.4416 5.84094 11.4418C2.76117 11.4418 0.263843 8.94509 0.263672 5.86536C0.263672 2.78548 2.76106 0.288086 5.84094 0.288086C8.92067 0.288258 11.4174 2.78559 11.4174 5.86536Z" fill="currentColor" />
              <path d="M13.7372 12.9078L12.9323 13.7127L9.9732 10.7536L10.7781 9.94867L13.7372 12.9078Z" fill="currentColor" />
            </svg>
          </InputGroupAddon>
          <InputGroupInput ref={search} data-modal-autofocus className="h-full min-w-0 [&::-webkit-search-cancel-button]:hidden" type="search" aria-label={t('search')}
            placeholder={t('search')} value={query} {...searchHandlers} />
          {query !== '' && <InputGroupAddon align="inline-end" className="py-0">
            <UiButton variant="ghost" size="icon-xs" type="button" aria-label={t('clear-search')}
              {...buttonHandlers}><IconCloseOutlineRegular /></UiButton>
          </InputGroupAddon>}
        </InputGroup>
      </div>
      <div className={inline ? 'min-w-0' : 'flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 pb-[18px]'} aria-busy={config.status === 'loading'}>
        {(['application', 'input', 'menus', 'approval'] as const).map((group) => {
          const rows = matches.filter(row => row.group === group)
          if (rows.length === 0) return null
          return <section key={group} aria-label={t(group)}>
            {group !== 'application' && <h3 className="mt-[18px] mx-2 mb-1 text-muted-foreground text-xs leading-4.5 font-normal">{t(group)}</h3>}
            <ul className="p-0 m-0 list-none">{rows.map((row) => {
              const buttonHandlers = { onClick: () => { if ('modified' in row) setTarget(row) } }
              return <li key={row.id} className="group/row relative flex items-center justify-between gap-2 rounded-md box-border min-h-[42px] p-2 text-foreground text-sm leading-4.5 hover:has-[>button:enabled]:bg-accent">
                {'modified' in row && target?.id !== row.id && <UiButton variant="ghost" size="icon-sm" type="button" className="absolute inset-0 size-full disabled:cursor-default disabled:opacity-45"
                  aria-label={t('edit-label', { command: row.label })} disabled={busy || config.status !== 'ready'}
                  {...buttonHandlers} />}
                <span className="relative pointer-events-none min-w-0 overflow-hidden text-ellipsis whitespace-nowrap">{row.label}</span>
                <span className="relative flex items-center justify-between gap-2 shrink-0 pointer-events-none has-[[data-shortcut-modal='shortcut-edit']]:pointer-events-auto has-[[data-shortcut-modal='shortcut-edit']]:max-w-full">
                  {'modified' in row
                    ? target?.id === row.id
                      ? <ShortcutEditor key={row.id} target={row} {...editorProps} />
                      : <>
                        <span className="inline-flex items-center justify-center w-5 h-[26px] text-muted-foreground opacity-0 group-has-[:focus-visible]/row:opacity-100 group-hover/row:opacity-100 [@media(hover:none)]:opacity-100"><ShortcutIcon kind="edit" /></span>
                        {row.keys.length === 0 ? <span className="inline-flex items-center justify-center box-border h-[26px] py-1.5 px-4 rounded-lg bg-muted text-muted-foreground text-xs leading-3.5 whitespace-nowrap">{t('unbound')}</span> : <ShortcutKeys keys={row.keys} className="box-border justify-center h-[26px] px-3 rounded-lg bg-muted text-muted-foreground" />}
                      </>
                    : <ShortcutKeys keys={row.keys} className="h-[26px] text-muted-foreground" />}
                </span>
              </li>
            })}</ul>
          </section>
        })}
        {matches.length === 0 && <p className="my-1.5 mx-0 text-muted-foreground text-xs leading-4.5" role="status">{t('empty')}</p>}
      </div>
      <footer className={inline ? 'flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-xs text-muted-foreground' : 'flex-none flex items-center justify-between gap-3 min-h-[52px] px-6 border-0 border-t border-solid border-t-border text-xs leading-4.5'}>
        <UiButton variant="ghost" size="sm" type="button" className="inline-flex items-center gap-2 px-0 disabled:cursor-default disabled:opacity-45" disabled={busy || config.status !== 'ready' || modifiedCount === 0}
          {...buttonHandlers2}>
          <IconRefreshOutlineRegular size={12} />{t('reset-all')}
        </UiButton>
        {modifiedCount > 0 && <span className="text-muted-foreground">{t('modified-count', { count: modifiedCount })}</span>}
      </footer>
    </div>
  )
  return <>
    {inline ? content : <Dialog open={open} onOpenChange={closeReference}>
      <DialogContent aria-label={t('title')} aria-describedby={undefined} showCloseButton={false} className="flex max-h-[calc(100dvh-48px)] flex-col overflow-hidden gap-0 p-0 box-border w-[min(480px,100%)] h-[600px] max-h-[calc(100dvh-108px)] p-0 gap-0 translate-y-[30px] focus:outline-hidden" data-shortcut-modal="shortcuts">
        <DialogTitle asChild><span className="sr-only">{t('title')}</span></DialogTitle>{content}
      </DialogContent>
    </Dialog>}
    <Dialog open={open && resetRevision !== null} onOpenChange={closeResetConfirmation}>
      <DialogContent className="flex max-h-[calc(100dvh-48px)] flex-col overflow-hidden" aria-label={t('reset-title')} closeLabel={t('close-confirmation')}>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
          <DialogHeader className="pr-6">
            <DialogTitle>{t('reset-title')}</DialogTitle>
            <DialogDescription>{t('reset-description')}</DialogDescription>
          </DialogHeader>
        </div>
        <DialogFooter>
          <UiButton type="button" variant="ghost" data-modal-autofocus disabled={busy} onClick={cancelReset}>{t('cancel')}</UiButton>
          <UiButton type="button" disabled={busy || config.status !== 'ready'} onClick={confirmReset}>{t('reset')}</UiButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    {toast !== null && <Toast key={toast.seq} text={toast.text} onDone={dismissToast}
      icon={<ShortcutIcon kind={toast.error ? 'error' : 'success'} className={toast.error ? 'text-amber-500' : 'text-green-500'} />} />}
  </>
}
