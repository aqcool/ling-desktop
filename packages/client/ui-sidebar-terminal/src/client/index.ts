/** Register interactive terminal tabs and explicit process cleanup with the sidebar. */
import type { ShortcutCommandId } from '@deepseek-ai/dsh-client-shortcuts/client'
import type { Context } from '@deepseek-ai/cordis'
import type { WebTerminalId, WebTerminalInfo } from '@deepseek-ai/dsh-api-terminal-controller/types'
import type { SidebarRightTabParamsMap, TabId } from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type {} from '@deepseek-ai/dsh-api-terminal-controller/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type {} from '@deepseek-ai/dsh-client-ui-theme/client'
import { PluginArtworkTerminal } from '@deepseek-ai/dsh-client-ui-components/client'
import { TerminalGuide, type TerminalGuideInjected } from './TerminalGuide.tsx'
import { LazyTerminalBody } from './LazyTerminalBody.tsx'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import { bottomKey, BottomTerminal, TerminalToggle, type BottomInjected, type BottomPanel, type ToggleInjected } from './BottomTerminal.tsx'
import { TerminalTitle } from './TerminalTitle.tsx'
import { AgentTerminalOpener, type AgentTerminalOpenerInjected } from './AgentTerminalOpener.tsx'
// import { TerminalRecovery, type TerminalRecoveryInjected } from './TerminalRecovery.tsx'
// import { TerminalCleanup, type TerminalCleanupInjected } from './TerminalCleanup.tsx'
import type { TerminalInjected } from './face.ts'
import { en, ja, es, fr, de, ru, pt, zh } from './locales.ts'

/** Services needed by the terminal's two sidebar seats. */
export const inject = ['slots', 'locale', 'sidebarRight', 'sidebarRightTabs', 'webTerminals', 'theme', 'shortcuts']

/**
 * Register the terminal type, observable views and background process cleanup.
 * @param ctx - Client root Context with sidebar and terminal services.
 */
export function apply(ctx: Context): void {
  // let disposed = false
  // const recovered = new Map<SessionId, Promise<void>>()
  // ctx.effect(() => () => { disposed = true; recovered.clear() }, 'ui-sidebar-terminal.lifetime')
  const panels = createSnapshotStore<ReadonlyMap<SessionId, BottomPanel>>(new Map())
  const storageKey = (id: SessionId) => `dsh.terminal.bottom.v1.${id}`
  // Only restore bindings the controller knows about. Stale layout data must never launch new shells.
  const restore = (sessionId: SessionId): BottomPanel => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(storageKey(sessionId)) ?? 'null')
      if (saved && typeof saved === 'object' && 'tabs' in saved && Array.isArray(saved.tabs)) {
        const tabs = [...new Set(saved.tabs.filter((n: unknown): n is number =>
          typeof n === 'number' && Number.isSafeInteger(n) && n > 0
          && ctx.webTerminals.boundTerminal(sessionId, bottomKey(n)) !== undefined))]
        const active = 'active' in saved && typeof saved.active === 'number' && tabs.includes(saved.active) ? saved.active : tabs[0]
        if (active !== undefined) return { tabs, active, visible: true }
      }
    } catch { /* Storage can be unavailable or contain an incomplete layout. */ }
    return { tabs: [1], active: 1, visible: true }
  }
  const setPanel = (sessionId: SessionId, panel?: BottomPanel): void => {
    const next = new Map(panels.getSnapshot())
    if (panel === undefined) next.delete(sessionId)
    else next.set(sessionId, panel)
    panels.set(next)
    try {
      if (panel === undefined) localStorage.removeItem(storageKey(sessionId))
      else localStorage.setItem(storageKey(sessionId), JSON.stringify({ tabs: panel.tabs, active: panel.active }))
    } catch { /* The in-memory panel still works without browser storage. */ }
  }
  const toggle = (sessionId: SessionId): void => {
    const panel = panels.getSnapshot().get(sessionId)
    setPanel(sessionId, panel ? { ...panel, visible: !panel.visible } : restore(sessionId))
  }
  const add = (sessionId: SessionId): void => {
    const tabs = panels.getSnapshot().get(sessionId)?.tabs ?? []
    let active = 1
    while (tabs.includes(active)) active++
    setPanel(sessionId, { tabs: [...tabs, active], active, visible: true })
  }
  const end = (sessionId: SessionId, index: number): void => {
    const panel = panels.getSnapshot().get(sessionId)
    if (!panel?.tabs.includes(index)) return
    const tabs = panel.tabs.filter(n => n !== index)
    const active = panel.active === index ? tabs[Math.max(0, panel.tabs.indexOf(index) - 1)] : panel.active
    setPanel(sessionId, active === undefined ? undefined : { ...panel, tabs, active })
    ctx.webTerminals.close(sessionId, bottomKey(index), bottomKey(index))
  }
  ctx.effect(() => {
    // retainTabs replaces the entire inventory. Collapsed and off-screen panels still own their PTYs.
    const sync = (): void => {
      const sidebar = ctx.sidebarRight.openTabs.getSnapshot().filter(tab => tab.kind === 'terminal')
      const bottom = [...panels.getSnapshot()].flatMap(([sessionId, panel]) =>
        panel.tabs.map(index => ({ sessionId, tabId: bottomKey(index), contentId: bottomKey(index) })))
      ctx.webTerminals.retainTabs([...sidebar, ...bottom])
    }
    const unsubscribe = ctx.sidebarRight.openTabs.subscribe(sync)
    const unsubscribePanels = panels.subscribe(sync)
    sync()
    return () => { unsubscribe(); unsubscribePanels(); ctx.webTerminals.retainTabs([]) }
  }, 'ui-sidebar-terminal.window-holds')
  const target = (sessionId: SessionId, key: string): SidebarRightTabParamsMap['terminal'] | undefined =>
    ctx.sidebarRight.tabDomain.occurrence(sessionId, { id: key as TabId }).navigation.getSnapshot().params
  const terminalId = (sessionId: SessionId, key: string): WebTerminalId | undefined => {
    const params = target(sessionId, key)
    return params !== undefined && 'terminalId' in params ? params.terminalId : undefined
  }
  const view = (sessionId: SessionId, key: string) => {
    const params = target(sessionId, key)
    const contentId = ctx.sidebarRight.tabDomain.occurrence(sessionId, { id: key as TabId }).navigation.getSnapshot().address
    return ctx.webTerminals.view(sessionId, key, contentId, terminalId(sessionId, key),
      params !== undefined && 'shellPath' in params ? params.shellPath : undefined)
  }
  const namespace = 'sidebarTerminal'
  const id = '@deepseek-ai/dsh-client-ui-sidebar-terminal'
  const t = ctx.locale.bind(namespace)
  ctx.effect(() => ctx.shortcuts.register({
    id: 'terminal.new' as ShortcutCommandId, label: () => t('new'), aliases: ['new terminal', 'shell'],
    defaults: {
      'desktop:macos': { code: 'Backquote', modifiers: ['control'] },
      'desktop:windows': { code: 'Backquote', modifiers: ['control'] },
      'desktop:linux': { code: 'Backquote', modifiers: ['control'] },
      'web:macos': { code: 'Backquote', modifiers: ['control'] },
      'web:windows': { code: 'Backquote', modifiers: ['control'] },
    },
    regions: ['page', 'editable', 'terminal'], modals: [],
    resolve: ({ target: element }) => {
      const target = ctx.sidebarRight.commandTarget(element)
      if (target === undefined) return { status: 'blocked', reason: t('shortcut.noSession') }
      return { status: 'handled', run: () => { ctx.sidebarRight.openTabFromTarget('terminal', target) } }
    },
  }), 'ui-sidebar-terminal: shortcut')
  const binding = { code: 'KeyJ', modifiers: ['primary'] } as const
  ctx.effect(() => ctx.shortcuts.register({
    id: 'terminal.toggle' as ShortcutCommandId, label: () => t('toggle'), aliases: ['bottom terminal'],
    defaults: { 'desktop:macos': binding, 'desktop:windows': binding, 'desktop:linux': binding },
    regions: ['page', 'editable', 'terminal'], modals: [],
    resolve: () => {
      const target = ctx.sidebarRight.commandTarget(null)
      if (target === undefined) return { status: 'blocked', reason: t('shortcut.noSession') }
      return { status: 'handled', run: () => { if (ctx.sidebarRight.isTargetCurrent(target)) toggle(target.sessionId) } }
    },
  }), 'ui-sidebar-terminal.toggle')
  ctx.effect(() => ctx.locale.register(namespace, { zh, en, ja, es, fr, de, ru, pt }), 'ui-sidebar-terminal.copy')
  ctx.effect(() => ctx.sidebarRightTabs.register({
    id, kind: 'terminal', multiple: true, priority: 'builtin', title: () => t('title'),
    guide: [{ id: 'new', order: 20, title: () => t('new'), description: () => t('description'), icon: PluginArtworkTerminal }],
  }), 'ui-sidebar-terminal.type')
  ctx.effect(() => ctx.sidebarRight.registerCloseHandler('terminal', (sessionId, tab) => {
    ctx.webTerminals.close(sessionId, tab.id, tab.contentId, terminalId(sessionId, tab.id))
  }), 'ui-sidebar-terminal.close')
  const inject = (sessionId: SessionId): TerminalInjected => ({
    view: key => view(sessionId, key),
    keyedHooks: { terminal: key => view(sessionId, key).state },
  })
  ctx.effect(() => ctx.slots.inject('sidebar.right.tab.guide.entry', () => ctx.slots.register({
    name: 'sidebar.right.tab.guide.entry', key: id, locale: namespace,
    inject: (sessionId): TerminalGuideInjected => ({
      hooks: { shortcuts: ctx.shortcuts.catalog },
      loadShells: signal => ctx.webTerminals.launchShells(sessionId, signal),
      selectShell: (path) => { ctx.webTerminals.selectShell(path) },
    }),
  }, TerminalGuide)), 'ui-sidebar-terminal.guide')
  ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register(
    { name: 'sidebar.right.pane.tab', key: id, locale: namespace,
      inject,
    }, LazyTerminalBody,
  )), 'ui-sidebar-terminal.body')
  ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab.title', () => ctx.slots.register(
    { name: 'sidebar.right.pane.tab.title', key: id, locale: namespace, inject }, TerminalTitle,
  )), 'ui-sidebar-terminal.title')
  const openAgentTerminals = (sessionId: SessionId, terminals: readonly WebTerminalInfo[]): void => {
    for (const info of terminals) {
      if (info.origin !== 'agent' || info.state !== 'running' || ctx.webTerminals.isRepresented(sessionId, info.id)) continue
      const before = new Set(ctx.sidebarRight.tabsIn(sessionId).map(tab => tab.id))
      ctx.sidebarRight.openTabIn(sessionId, 'terminal', { params: { terminalId: info.id } })
      // Binding before the body mounts keeps the tab attached to this terminal across reload.
      const opened = ctx.sidebarRight.tabsIn(sessionId).find(tab => tab.kind === 'terminal' && !before.has(tab.id))
      if (opened !== undefined) ctx.webTerminals.bind(sessionId, opened.contentId, info.id)
    }
  }
  // Terminals each Session's latest roster listed under Agent control. One that leaves the roster while the Agent
  // controls it was ended by the Agent or its Session, so this window closes the tabs bound to it.
  const agentControlled = new Map<SessionId, ReadonlySet<WebTerminalId>>()
  const closeEndedAgentTerminals = (sessionId: SessionId, terminals: readonly WebTerminalInfo[]): void => {
    const listed = new Set(terminals.map(info => info.id))
    const ended = new Set([...agentControlled.get(sessionId) ?? []].filter(terminal => !listed.has(terminal)))
    const controlled = terminals.filter(info => info.origin === 'agent' && info.control === 'agent')
    agentControlled.set(sessionId, new Set(controlled.map(info => info.id)))
    if (ended.size === 0) return
    for (const tab of ctx.sidebarRight.tabsIn(sessionId)) {
      const bound = tab.kind === 'terminal' ? ctx.webTerminals.boundTerminal(sessionId, tab.contentId) : undefined
      if (bound !== undefined && ended.has(bound)) ctx.sidebarRight.closeIn(sessionId, tab.id)
    }
  }
  const watches = new Map<SessionId, AgentTerminalOpenerInjected>()
  ctx.effect(() => ctx.slots.inject('conversation.session.header.actions', () => ctx.slots.register({
    name: 'conversation.session.header.actions', id: 'agent-terminals', locale: namespace,
    inject: (sessionId): AgentTerminalOpenerInjected => {
      let watch = watches.get(sessionId)
      if (watch === undefined) {
        watch = {
          watchAgentTerminals: () => ctx.webTerminals.watch(sessionId, (terminals) => {
            closeEndedAgentTerminals(sessionId, terminals)
            openAgentTerminals(sessionId, terminals)
          }),
        }
        watches.set(sessionId, watch)
      }
      return watch
    },
  }, AgentTerminalOpener)), 'ui-sidebar-terminal.agent-terminals')
  ctx.effect(() => ctx.slots.inject('conversation.session.header.controls', () => ctx.slots.register({
    name: 'conversation.session.header.controls', id, locale: namespace,
    inject: (sessionId): ToggleInjected => ({
      hooks: { panels, shortcuts: ctx.shortcuts.catalog },
      toggle: () => { toggle(sessionId) },
    }),
  }, TerminalToggle)), 'ui-sidebar-terminal.toggle-button')
  ctx.effect(() => ctx.slots.inject('conversation.bottom', () => ctx.slots.register({
    name: 'conversation.bottom', locale: namespace,
    inject: (sessionId): BottomInjected => {
      const bottomView = (key: string) => ctx.webTerminals.view(sessionId, key, key)
      return {
        hooks: { panels },
        keyedHooks: { terminal: key => bottomView(key).state },
        view: bottomView,
        toggle: () => { toggle(sessionId) },
        add: () => { add(sessionId) },
        select: (active) => {
          const panel = panels.getSnapshot().get(sessionId)
          if (panel?.tabs.includes(active) && panel.active !== active) setPanel(sessionId, { ...panel, active })
        },
        end: (index) => { end(sessionId, index) },
        restart: (index) => { end(sessionId, index); add(sessionId) },
      }
    },
  }, BottomTerminal)), 'ui-sidebar-terminal.bottom')
  // ctx.effect(() => ctx.slots.inject('conversation.session.header.actions', () => ctx.slots.register({
  //   name: 'conversation.session.header.actions', id, locale: namespace,
  //   inject: (sessionId): TerminalRecoveryInjected => ({
  //     restore: () => {
  //       let pending = recovered.get(sessionId)
  //       if (pending === undefined) {
  //         for (const tab of ctx.sidebarRight.tabsIn(sessionId)) {
  //           if (tab.kind === 'terminal') view(sessionId, tab.id)
  //         }
  //         pending = ctx.webTerminals.recover(sessionId).then((terminals) => {
  //           if (disposed) return
  //           for (const info of terminals) ctx.sidebarRight.openTabIn(sessionId, 'terminal', {
  //             params: { terminalId: info.id },
  //           })
  //         }).catch((error: unknown) => { recovered.delete(sessionId); throw error })
  //         recovered.set(sessionId, pending)
  //       }
  //       return pending
  //     },
  //   }),
  // }, TerminalRecovery)), 'ui-sidebar-terminal.recovery')
  // ctx.effect(() => ctx.slots.inject('shell.overlay', () => ctx.slots.register({
  //   name: 'shell.overlay', id, locale: namespace,
  //   inject: (): TerminalCleanupInjected => ({
  //     hooks: { closeFailures: ctx.webTerminals.closeFailures },
  //     retryClose: (terminalId) => { ctx.webTerminals.retryClose(terminalId) },
  //   }),
  // }, TerminalCleanup)), 'ui-sidebar-terminal.cleanup')
}
