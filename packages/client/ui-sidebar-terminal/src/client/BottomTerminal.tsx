/** Session controls and a vertically resizable terminal below the main conversation. */
import { Suspense, useCallback, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { ShortcutCatalogEntry } from '@deepseek-ai/dsh-client-shortcuts/client'
import type { HostObservable, InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import {
  Separator, TooltipContent, UiButton, TooltipTrigger, UiTooltip, Tabs, TabsList, TabsTrigger, IconChevronDownOutlineRegular,
  IconCloseOutlineRegular, IconPlusOutlineRegular, IconTerminalOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-components/client'
import type { TerminalInjected } from './face.ts'
import { LazyTerminalSurface } from './LazyTerminalBody.tsx'

const CLS_CONTROL = 'size-7 shrink-0 p-0'

export interface BottomPanel {
  readonly tabs: readonly number[]
  readonly active: number
  readonly visible: boolean
}

export function bottomKey(index: number): string {
  return index === 1 ? 'bottom://terminal' : `bottom://terminal/${index}`
}

type Panels = HostObservable<ReadonlyMap<SessionId, BottomPanel>>
export interface ToggleInjected {
  hooks: { panels: Panels; shortcuts: HostObservable<readonly ShortcutCatalogEntry[]> }
  toggle: () => void
}

export interface BottomInjected extends TerminalInjected {
  hooks: { panels: Panels }
  toggle: () => void
  add: () => void
  select: (index: number) => void
  end: (index: number) => void
  restart: (index: number) => void
}

type ToggleProps = PropsRuntime<'conversation.session.header.controls'> & PropsLocale<'sidebarTerminal'> & InjectFace<ToggleInjected>
type PanelProps = PropsRuntime<'conversation.bottom'> & PropsLocale<'sidebarTerminal'> & InjectFace<BottomInjected>

export function TerminalToggle({ sessionId, usePanels, useShortcuts, toggle, t }: ToggleProps) {
  const open = usePanels(panels => panels.get(sessionId)?.visible === true)
  const shortcut = useShortcuts(entries => entries.find(entry => entry.id === 'terminal.toggle'))
  return <UiTooltip delayMs={500}>
    <TooltipTrigger asChild>
      <UiButton type="button" variant="ghost" size="icon-sm" className={CLS_CONTROL} aria-pressed={open} aria-label={t('toggle')}
        aria-keyshortcuts={shortcut?.aria} onClick={toggle}><IconTerminalOutlineRegular /></UiButton>
    </TooltipTrigger>
    <TooltipContent side="bottom" portal={false} shortcutKeys={shortcut?.keys}>{t('toggle')}</TooltipContent>
  </UiTooltip>
}

export function BottomTerminal(props: PanelProps) {
  const panel = props.usePanels(panels => panels.get(props.sessionId))
  if (panel === undefined) return null
  return <Panel key={props.sessionId} {...props} panel={panel} />
}

const MIN = 18
const MAX = 65
const clamp = (value: number) => Math.max(MIN, Math.min(MAX, Math.round(value)))

function Panel(props: PanelProps & { panel: BottomPanel }) {
  const { panel, t, view, useTerminal, toggle, add } = props
  const prefix = useId()
  const shell = useTerminal(bottomKey(panel.active), state => state?.info?.shell.name)
  const [height, setHeight] = useState(34)
  const root = useRef<HTMLElement>(null)
  const pointerDown = useCallback((event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
  }, [])
  const pointerMove = useCallback((event: PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    const bounds = root.current?.closest('[data-phase]')?.getBoundingClientRect()
    if (bounds?.height) setHeight(clamp(100 * (bounds.bottom - event.clientY) / bounds.height))
  }, [])
  const keyDown = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    const step = event.key === 'ArrowUp' ? 5 : -5
    setHeight(value => clamp(value + step))
  }, [])
  return <section ref={root} hidden={!panel.visible} className="relative flex flex-none flex-col min-h-[min(140px,50%)] border-t border-t-solid border-t-input bg-background hidden:hidden" style={{ height: `${height}%` }}
    data-bottom-terminal="" aria-label={t('title')}>
    <Separator className="absolute -top-[5px] inset-x-0 z-[1] cursor-ns-resize touch-none select-none data-[orientation=horizontal]:h-[9px] bg-transparent after:absolute after:inset-x-0 after:top-1/2 after:h-px hover:after:bg-border focus-visible:after:bg-border active:after:bg-border" decorative={false} tabIndex={0} aria-label={t('resize')} orientation="horizontal"
      aria-valuemin={MIN} aria-valuemax={MAX} aria-valuenow={height}
      onPointerDown={pointerDown} onPointerMove={pointerMove} onKeyDown={keyDown} />
    <div className="flex items-center gap-1.5 pt-[5px] pr-3 pb-0 pl-4 text-sm text-muted-foreground">
      <span className="font-medium text-foreground">{t('title')}</span>
      <span className="max-w-[16%] truncate">{shell}</span>
      <Tabs value={String(panel.active)} activationMode="manual" className="contents"><TabsList className="flex min-w-0 flex-1 justify-start gap-1 bg-transparent p-0 overflow-x-auto [scrollbar-width:none] group-data-[orientation=horizontal]/tabs:h-8" aria-label={t('title')}>
        {panel.tabs.map(index => <Tab key={index} {...props} prefix={prefix} index={index} />)}
      </TabsList></Tabs>
      <UiTooltip>
        <TooltipTrigger asChild>
          <UiButton type="button" variant="ghost" size="icon-sm" className={CLS_CONTROL} aria-label={t('new')} onClick={add}><IconPlusOutlineRegular /></UiButton>
        </TooltipTrigger>
        <TooltipContent portal={false}>{t('new')}</TooltipContent>
      </UiTooltip>
      <UiTooltip>
        <TooltipTrigger asChild>
          <UiButton type="button" variant="ghost" size="icon-sm" className={CLS_CONTROL} aria-label={t('collapse')} onClick={toggle}><IconChevronDownOutlineRegular /></UiButton>
        </TooltipTrigger>
        <TooltipContent portal={false}>{t('collapse')}</TooltipContent>
      </UiTooltip>
    </div>
    {panel.tabs.map((index) => {
      const model = view(bottomKey(index))
      return <Screen key={model.id} {...props} prefix={prefix} index={index} />
    })}
  </section>
}

type TabProps = PanelProps & { panel: BottomPanel; index: number; prefix: string }

function Tab({ panel, index, prefix, t, useTerminal, select, end }: TabProps) {
  const cwd = useTerminal(bottomKey(index), state => state?.info?.cwd)
  const name = cwd?.split(/[/\\]/u).filter(Boolean).at(-1) ?? t('title')
  const title = index === 1 ? name : `${name} ${index}`
  const active = panel.active === index
  const tab = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (active && panel.visible) tab.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [active, panel.visible, title])
  const activate = useCallback(() => { select(index) }, [index, select])
  const close = useCallback(() => { end(index) }, [end, index])
  const navigate = useCallback((event: KeyboardEvent<HTMLButtonElement>) => {
    const { tabs } = panel
    const pos = tabs.indexOf(index)
    let next: number
    switch (event.key) {
      case 'ArrowLeft': next = (pos + tabs.length - 1) % tabs.length; break
      case 'ArrowRight': next = (pos + 1) % tabs.length; break
      case 'Home': next = 0; break
      case 'End': next = tabs.length - 1; break
      case 'Delete': event.preventDefault(); end(index); return
      default: return
    }
    event.preventDefault()
    // Arrow keys move focus within the strip. Enter or Space activates the shell and focuses its input.
    document.getElementById(`${prefix}-tab-${tabs[next]}`)?.focus()
  }, [panel, index, end, prefix])
  return <div className="flex flex-none items-center max-w-[min(144px,100%)] h-7 pr-1 rounded-md data-[active=true]:text-foreground data-[active=true]:bg-accent hover:text-foreground hover:bg-accent [@media(hover:hover)_and_(pointer:fine)]:data-[active=false]:not-hover:not-focus-within:[&>button:last-child]:pointer-events-none [@media(hover:hover)_and_(pointer:fine)]:data-[active=false]:not-hover:not-focus-within:[&>button:last-child]:opacity-0" ref={tab} data-active={active} role="presentation">
    <TabsTrigger value={String(index)} type="button" className="h-full min-w-0 justify-start border-0 bg-transparent pr-1 pl-2 text-inherit font-normal data-[state=active]:bg-transparent dark:data-[state=active]:bg-transparent group-data-[variant=default]/tabs-list:data-[state=active]:shadow-none focus-visible:-outline-offset-2" aria-selected={active} tabIndex={active ? 0 : -1}
      id={`${prefix}-tab-${index}`} aria-controls={`${prefix}-screen-${index}`}
      title={title} onClick={activate} onKeyDown={navigate}><span className="truncate">{title}</span></TabsTrigger>
    <UiButton type="button" variant="ghost" size="icon-xs" className="flex-none [&_svg]:size-3" aria-label={`${t('end')} ${title}`}
      onClick={close}><IconCloseOutlineRegular /></UiButton>
  </div>
}

function Screen({ panel, index, prefix, view, useTerminal, useTheme, t, restart }: TabProps) {
  const key = bottomKey(index)
  const startNew = useCallback(() => { restart(index) }, [index, restart])
  const state = useTerminal(key)
  const theme = useTheme(value => value)
  const active = panel.active === index
  return <div className="not-[hidden]:flex not-[hidden]:flex-1 not-[hidden]:min-h-0" role="tabpanel" hidden={!active}
    id={`${prefix}-screen-${index}`} aria-labelledby={`${prefix}-tab-${index}`}>
    <Suspense fallback={null}>
      <LazyTerminalSurface model={view(key)} state={state} theme={theme} t={t}
        visible={active && panel.visible} onNew={startNew} />
    </Suspense>
  </div>
}
