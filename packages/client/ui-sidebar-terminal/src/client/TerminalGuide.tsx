/** Shell launch menu owned by the terminal provider's guide entry. */
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import type { ShortcutCatalogEntry } from '@deepseek-ai/dsh-client-shortcuts/client'
import type { HostObservable } from '@deepseek-ai/dsh-client-ui-slots/client'
import { MenuNavigation, DropdownMenu, UiButton, PluginArtworkTerminal, ShortcutKeys, IconChevronDownOutlineRegular, DropdownMenuContent, DropdownMenuTrigger } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { TerminalLaunchShells } from '@deepseek-ai/dsh-api-terminal-controller/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import type {} from './locales.ts'

/** Provider-owned discovery and browser preference writes. */
export interface TerminalGuideInjected {
  readonly hooks: { readonly shortcuts: HostObservable<readonly ShortcutCatalogEntry[]> }
  /** @param signal - open menu lifetime. @returns current Host choices and browser preference. */
  readonly loadShells: (signal: AbortSignal) => Promise<TerminalLaunchShells>
  /** @param path - Host-discovered shell selected for the next terminal. */
  readonly selectShell: (path: string) => void
}

/** Session guide owner props, framework hooks and terminal actions. */
export type TerminalGuideProps = PropsRuntime<'sidebar.right.tab.guide.entry'> & PropsLocale<'sidebarTerminal'> & InjectFace<TerminalGuideInjected>

type MenuState = { phase: 'loading' } | { phase: 'ready'; choices: TerminalLaunchShells } | { phase: 'failed'; message: string }

/**
 * Open the remembered shell from the card or choose another shell from its menu.
 * The card displays its effective shortcut; the shell menu sits beside the title.
 * @param props - guide copy, enclosing tab actions and cancellable discovery.
 * @returns separate launch and menu buttons within one guide card.
 */
export function TerminalGuide({
  title, description, kind, useTabInfo, loadShells, selectShell, t, useShortcuts,
}: TerminalGuideProps): ReactNode {
  const shortcut = useShortcuts(entries => entries.find(entry => entry.id === 'terminal.new'))
  const { tab } = useTabInfo()
  const [open, setOpen] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<MenuState>({ phase: 'loading' })
  useEffect(() => {
    if (!open) return
    const lifetime = new AbortController()
    void loadShells(lifetime.signal).then((choices) => {
      if (!lifetime.signal.aborted) setState({ phase: 'ready', choices })
    }, (error: unknown) => {
      if (!lifetime.signal.aborted) setState({ phase: 'failed', message: error instanceof Error ? error.message : String(error) })
    })
    return () => { lifetime.abort() }
  }, [open, attempt, loadShells])
  const launchShell = useCallback(() => {
    tab.actions.openTab('terminal', { replaceTab: true })
  }, [tab.actions])
  const closeShellMenu = useCallback(() => { setOpen(false) }, [])
  const selectShellPath = useCallback((path: string) => {
    if (state.phase === 'failed') {
      setState({ phase: 'loading' })
      setAttempt(value => value + 1)
      return
    }
    selectShell(path)
    setOpen(false)
    tab.actions.openTab('terminal', { replaceTab: true, params: { shellPath: path } })
  }, [selectShell, state.phase, tab.actions])
  const toggleShellMenu = useCallback(() => {
    setState({ phase: 'loading' })
    setOpen(value => !value)
  }, [])
  const items = state.phase === 'ready'
    ? state.choices.shells.map(shell => ({ id: shell.path, label: shell.name }))
    : state.phase === 'loading'
      ? [{ id: 'loading', label: t('shellLoading'), disabled: true }]
      : [{ id: 'error', label: t('failed', { message: state.message }), disabled: true }, { id: 'retry', label: t('retry') }]
  return <div className="relative flex min-h-16 w-full items-center gap-4 rounded-md px-5 py-3" data-sidebar-right-guide-entry={kind}>
    <UiButton type="button" variant="outline" className="absolute inset-0 size-full focus-visible:-outline-offset-2" aria-label={description === undefined ? title : `${title} ${description}`} aria-keyshortcuts={shortcut?.aria}
      onClick={launchShell} />
    <span className="relative flex size-6 shrink-0 items-center justify-center text-muted-foreground pointer-events-none" aria-hidden="true"><PluginArtworkTerminal size={24} className="size-6" /></span>
    <span className="relative flex min-w-0 flex-1 flex-col gap-0.5 pointer-events-none">
      <span className="flex items-center min-w-0 gap-1">
        <span className="truncate text-sm font-normal leading-5 text-foreground" aria-hidden="true">{title}</span>
        <DropdownMenu open={open} modal={false}>
          <MenuNavigation
            open={open} portal autoFocus align="end" className="flex flex-none pointer-events-auto"
            items={items.length === 0 ? [{ id: 'empty', label: t('shellEmpty'), disabled: true }] : items}
            selectedId={state.phase === 'ready' ? state.choices.selectedShell : undefined}
            onClose={closeShellMenu}
            onSelect={selectShellPath}
            anchor={<UiButton type="button" variant="ghost" size="icon-xs" className="size-5 shrink-0 p-0 [&_svg]:size-3.5 [&_svg]:text-muted-foreground" aria-label={t('shell')} aria-haspopup="menu" aria-expanded={open}
              onClick={toggleShellMenu}>
              <IconChevronDownOutlineRegular />
            </UiButton>} >
            {({ anchor, anchorProps, triggerProps, content }) => (
              <span {...anchorProps}>
                {anchor}
                {triggerProps !== undefined && <DropdownMenuTrigger asChild><span {...triggerProps} /></DropdownMenuTrigger>}
                {content !== undefined && <DropdownMenuContent {...content} />}
              </span>
            )}
          </MenuNavigation>
        </DropdownMenu>
      </span>
      {description !== undefined && <span className="truncate text-xs font-normal leading-4 text-muted-foreground" aria-hidden="true">{description}</span>}
    </span>
    {shortcut !== undefined && shortcut.keys.length > 0 && <ShortcutKeys keys={shortcut.keys} className="relative pointer-events-none" />}
  </div>
}
