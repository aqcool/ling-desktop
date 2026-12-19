/** Common browser chrome; a presentation adapter attaches the page inside its content container. */
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { SyntheticEvent, ReactNode } from 'react'
import {
  TooltipContent, TooltipTrigger, UiTooltip, UiButton, UiInput, IconChevronLeftOutlineRegular, IconChevronRightOutlineRegular,
  IconLinkOutlineRegular, IconRefreshOutlineRegular, IconRightUpOutlineRegular, SHIELD_OUTLINE_PATH, ICON_REGULAR_STROKE,
} from '@deepseek-ai/dsh-client-ui-components/client'
import type { InjectFace, PropsLocale, PropsRuntime, PropsStore } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { BrowserInjected } from '../browser/BrowserController.ts'
import { emptyBrowserFrame } from '../browser/BrowserFrame.ts'
import { currentBrowserTarget } from '../browser/BrowserPersistence.ts'
import type { BrowserStore } from '../browser/store.ts'

const CLS_TOOL = 'inline-flex flex-none items-center justify-center size-7 p-0 disabled:cursor-default'
const CLS_FAILURE = 'flex-none py-1.5 px-3 text-destructive text-xs font-normal font-sans bg-[color-mix(in_srgb,var(--destructive)_8%,transparent)]'

const EMPTY_FRAME = emptyBrowserFrame()

function SandboxPolicyIcon({ sandboxed }: { readonly sandboxed: boolean }): ReactNode {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path d={SHIELD_OUTLINE_PATH} stroke="currentColor" strokeWidth={ICON_REGULAR_STROKE} strokeLinejoin="round" />
      {sandboxed
        ? <path d="M12.1654 5.7552L8.9447 9.41475C8.73044 9.65816 8.53628 9.8804 8.35774 10.0423C8.1713 10.2114 7.94235 10.3717 7.64016 10.4254C7.48207 10.4535 7.32 10.4552 7.16151 10.4294C6.85843 10.3801 6.62728 10.2223 6.43836 10.0559C6.25752 9.89653 6.06037 9.67732 5.84264 9.43705L4.72925 8.20897L5.63557 7.38707L6.74897 8.61594C6.98603 8.87755 7.12974 9.03533 7.24673 9.13839C7.31033 9.19443 7.34485 9.21476 7.35823 9.22122C7.38068 9.22484 7.40352 9.22515 7.42593 9.22122C7.40522 9.22502 7.42893 9.23294 7.53583 9.136C7.65132 9.03126 7.79316 8.87139 8.02643 8.60638L11.2479 4.94763L12.1654 5.7552Z" fill="currentColor" />
        : <path d="M10.6074 4.40278L8.00975 6.99973L10.6074 9.59739L9.59736 10.6074L6.9997 8.00978L4.40274 10.6074L3.3927 9.59739L5.98966 6.99973L3.3927 4.40278L4.40274 3.39273L6.9997 5.98969L9.59736 3.39273L10.6074 4.40278Z" fill="currentColor" transform="translate(1.2 0.8)" />}
    </svg>
  )
}

/** Browser body props assembled by the tab seat. */
export type BrowserBodyProps = PropsRuntime<'sidebar.right.pane.tab'>
  & PropsStore<BrowserStore>
  & PropsLocale<'sidebarBrowser'>
  & InjectFace<BrowserInjected>

function useBrowserDraft(url: string | undefined, revision: number): readonly [string, (value: string) => void] {
  const [edit, setEdit] = useState<{ readonly revision: number; readonly value: string }>()
  return [edit?.revision === revision ? edit.value : url ?? '',
    (value) => { setEdit({ revision, value }) }]
}

/** Render provider-neutral navigation state and optional controls. */
export function BrowserBody(props: BrowserBodyProps): ReactNode {
  const { mount, loadUrl, restore, goBack, goForward, reload, setSandbox, useBrowserState, useStore, useTabInfo, t } = props
  const { tab } = useTabInfo()
  useEffect(() => tab.actions.bindCommands({ refresh: () => { reload(tab.id) } }), [tab.actions, tab.id, reload])
  const saved = useStore(state => state.byTab[tab.id])
  const initial = useRef(saved)
  const initialUrl = useRef(tab.navigation.params?.url)
  const viewportId = useId()
  const [mountEpoch, setMountEpoch] = useState(0)
  const state = useBrowserState(tab.id)
  const frame = state?.frame ?? EMPTY_FRAME
  const restoreTarget = state === undefined ? currentBrowserTarget(initial.current) : state.restoreTarget
  const target = frame.target ?? restoreTarget
  const [draft, setDraft] = useBrowserDraft(target?.url ?? initialUrl.current, state?.addressRevision ?? 0)

  useLayoutEffect(() => {
    const hide = mount({
      tabId: tab.id, signal: tab.signal, viewportId, applicationOrigin: window.location.origin,
      initial: initial.current, initialUrl: initialUrl.current,
      openTab: (url) => { tab.actions.openTab('browser', { params: { url }, revealIfOpened: false }) },
    })
    setMountEpoch(value => value + 1)
    return hide
  }, [mount, tab.id, tab.signal, tab.actions, viewportId, props.actions])

  const unknown = frame.address === 'unknown'
  const externalUrl = unknown ? undefined : target?.url
  const sandboxed = frame.sandboxEnabled
  const failure = state?.addressFailure
  const error = frame.error
  const submit = (event: SyntheticEvent): void => { event.preventDefault(); loadUrl(tab.id, draft) }

  const restoreTab = useCallback((): void => { restore(tab.id) }, [restore, tab.id])

  const backHandlers = { onClick: () => { goBack(tab.id) } }
  const forwardHandlers = { onClick: () => { goForward(tab.id) } }
  const reloadHandlers = { onClick: () => { reload(tab.id) } }
  const placeholderHandlers = {
    onChange: (event) => { setDraft(event.currentTarget.value) },
  } satisfies React.ComponentProps<typeof UiInput>
  const externalHandlers = {
    onClick: externalUrl === undefined ? undefined : () => { window.open(externalUrl, '_blank', 'noopener,noreferrer') },
  } satisfies React.ComponentProps<typeof UiButton>
  const buttonHandlers = { onClick: () => { setSandbox(tab.id, !sandboxed) } }
  return (
    <div className="flex flex-auto flex-col h-full min-h-0 text-foreground bg-background">
      <form className="flex flex-none gap-1 items-center box-border h-9 px-2.5 border-b border-border" onSubmit={submit}>
        <UiButton variant="ghost" size="icon-sm" type="button" className={CLS_TOOL} aria-label={t('back')} title={t('back')} disabled={!frame.canGoBack} {...backHandlers}><IconChevronLeftOutlineRegular /></UiButton>
        <UiButton variant="ghost" size="icon-sm" type="button" className={CLS_TOOL} aria-label={t('forward')} title={t('forward')} disabled={!frame.canGoForward} {...forwardHandlers}><IconChevronRightOutlineRegular /></UiButton>
        <UiTooltip delayMs={500}>
          <TooltipTrigger asChild>
            <UiButton variant="ghost" size="icon-sm" type="button" className={CLS_TOOL} aria-label={t('reload')} aria-keyshortcuts={tab.refreshShortcut?.aria} disabled={target === undefined || mountEpoch === 0} {...reloadHandlers}><IconRefreshOutlineRegular /></UiButton>
          </TooltipTrigger>
          <TooltipContent side="bottom" portal={false} shortcutKeys={tab.refreshShortcut?.keys}>{t('reload')}</TooltipContent>
        </UiTooltip>
        <div className="group/address relative flex-auto min-w-0">
          <UiInput
            className={[
              'w-full h-7 box-border pr-8 pl-2.5 text-xs font-normal',
              unknown ? 'text-muted-foreground bg-popover focus:text-foreground focus:bg-background' : '',
            ].join(' ')}
            value={draft}
            aria-label={t('address.placeholder')}
            placeholder={t('address.placeholder')}
            spellCheck={false}
            {...placeholderHandlers}
          />
          {unknown && <span className="absolute top-1.5 right-2 pl-2 text-muted-foreground text-xs font-normal font-sans leading-4 pointer-events-none bg-popover group-focus-within/address:invisible group-focus-within/address:opacity-0">{t('address.changed')}</span>}
          <UiButton variant="ghost" size="icon-sm" type="submit" className={[CLS_TOOL, 'absolute top-0 right-0 invisible opacity-0 group-focus-within/address:visible group-focus-within/address:opacity-100'].join(' ')} aria-label={t('go')} title={t('go')}><IconLinkOutlineRegular /></UiButton>
        </div>
        <UiButton variant="ghost" size="icon-sm" type="button" className={CLS_TOOL} aria-label={t('external')} title={t('external')} disabled={externalUrl === undefined}
          {...externalHandlers}
        ><IconRightUpOutlineRegular size={14} /></UiButton>
        {sandboxed !== undefined && <UiButton variant="ghost" size="icon-sm"
          type="button"
          className={[CLS_TOOL, sandboxed ? '' : 'text-destructive bg-[color-mix(in_srgb,var(--destructive)_10%,transparent)]'].join(' ')}
          aria-label={t(sandboxed ? 'sandbox.disable' : 'sandbox.enable')}
          title={t(sandboxed ? 'sandbox.disable' : 'sandbox.enable')}
          aria-pressed={!sandboxed}
          {...buttonHandlers}
        ><SandboxPolicyIcon sandboxed={sandboxed} /></UiButton>}
      </form>
      {sandboxed === false && <div className="flex-none py-1.5 px-3 text-muted-foreground text-xs font-normal font-sans bg-[color-mix(in_oklab,_var(--color-amber-500)_10%,_transparent)]" role="status">{t('sandbox.warning')}</div>}
      {error !== undefined && <div className={CLS_FAILURE} role="status">{error.code !== undefined && error.description !== undefined
        ? t('load.failed.detail', { code: String(error.code), description: error.description })
        : t('load.failed')}</div>}
      {failure !== undefined && <div className={CLS_FAILURE} role="alert">{t(`error.${failure}`)}</div>}
      <div className="relative flex flex-auto min-w-0 min-h-0" aria-busy={frame.loading}>
        <div id={viewportId} className="flex flex-auto min-w-0 min-h-0" aria-label={t('type.label')} />
        {restoreTarget !== undefined && <section className="absolute inset-0 flex flex-col items-center gap-2.5 p-6 overflow-auto text-center [&>:last-child]:shrink-0 [&>:last-child]:mb-auto" aria-label={t('restore.previous')}>
          <p className="mt-auto mb-0 text-muted-foreground text-xs font-normal font-sans">{t('restore.previous')}</p>
          <p className="max-w-full m-0 wrap-anywhere text-sm font-normal font-sans font-medium">{restoreTarget.title}</p>
          <p className="max-w-full m-0 wrap-anywhere text-muted-foreground text-xs font-normal font-sans">{restoreTarget.url}</p>
          <UiButton type="button" size="sm" disabled={mountEpoch === 0} onClick={restoreTab}>
            {t('restore.action')}
          </UiButton>
        </section>}
        {restoreTarget === undefined && (target === undefined || frame.loading) && error === undefined && <div className="absolute inset-0 flex pointer-events-none">
          <div className="flex flex-auto items-center justify-center min-h-0 p-6 text-muted-foreground text-sm font-normal font-sans text-center">{t(target === undefined ? 'start' : 'loading')}</div>
        </div>}
      </div>
      {unknown && <p className="flex-none m-0 py-1 px-2.5 truncate text-muted-foreground text-xs font-normal font-sans border-t border-t-solid border-t-input">{t('address.unknown')}</p>}
    </div>
  )
}
