/** Preset selection settings: the roster, its default, mode help, a read-only view of each composition. */
import type { ReactNode } from 'react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import {
  DialogContent, Dialog, DialogFooter, DialogHeader, DialogTitle, TooltipContent, TooltipTrigger, UiTooltip,
  UiButton, IconBrowseOutlineRegular, Tag,
} from '@deepseek-ai/dsh-client-ui-components/client'
import type { ObservableSnapshot, SnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { AgentPresetSectionState } from './section-store.ts'
import { isBuiltInPreset, presetDisplayText } from './locales.ts'
import { requiresCodingTools } from './settings-store.ts'
import { PresetGuideDialog, presetGuide, trapPresetReaderTab, type PresetGuidePage } from './PresetGuideDialog.tsx'

/** Settings actions and their shared controller state. */
export interface AgentPresetSectionInjected {
  hooks: {
    agentPresetSection: SnapshotStore<AgentPresetSectionState>
    /** Shared Coding Tools preference; off hides the built-in PTC and Minimal cards. */
    developerTools: ObservableSnapshot<boolean>
  }
  load: () => Promise<void>
  /** Open one preset's declared composition in the read-only viewer. */
  view: (id: string) => Promise<void>
  /** Close the read-only viewer. */
  closeView: () => void
  makeDefault: (id: string) => Promise<void>
}
/** Props assembled by the settings renderer. */
export type AgentPresetSectionProps = PropsRuntime<'settings.section'> & PropsLocale<'settings.agentPreset'> & InjectFace<AgentPresetSectionInjected>

function CardDescription({ text }: { text: string }): ReactNode {
  const ref = useRef<HTMLSpanElement | null>(null)
  const [truncated, setTruncated] = useState(false)
  useLayoutEffect(() => {
    const el = ref.current
    /* v8 ignore next -- the ref is attached before layout effects run. */
    if (el === null) return
    const measure = () => { setTruncated(el.scrollHeight > el.clientHeight) }
    measure()
    // Card width follows the settings pane, which resizes with the window.
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => { observer.disconnect() }
  }, [text])
  return (
    // Capped near the card's own width: the default half-viewport bubble would
    // spill a description out of the settings dialog and across the app behind it.
    <UiTooltip delayMs={400} disabled={!truncated}>
      <TooltipTrigger asChild>
        {/* The empty title stops the card body's native tooltip from climbing to
        this span: a cut-off description answers with one bubble, not two. */}
        <span ref={ref} className="m-0 text-sm leading-[1.55] text-muted-foreground line-clamp-4 [overflow-wrap:anywhere] [@media(pointer:coarse)]:line-clamp-none" title="">{text}</span>
      </TooltipTrigger>
      <TooltipContent side="bottom" portal={false} maxWidth={360}>{text}</TooltipContent>
    </UiTooltip>
  )
}

/** The mode-help buttons of one card, each opening the guide on its own page. */
function PresetHelpButtons({ help, name, t, showGuide }: {
  readonly help: NonNullable<ReturnType<typeof presetGuide>>
  readonly name: string
  readonly t: AgentPresetSectionProps['t']
  readonly showGuide: (content: NonNullable<ReturnType<typeof presetGuide>>, page: PresetGuidePage) => void
}) {
  const explain = useCallback((): void => { showGuide(help, 'explanation') }, [help, showGuide])
  const howTo = useCallback((): void => { showGuide(help, 'usage') }, [help, showGuide])
  return (
    <div className="flex items-center gap-1 mr-auto">
      <UiButton type="button" variant="ghost" className="py-[5px] px-1.5 min-h-7" aria-label={`${t('modeExplanation')}: ${name}`}
        onClick={explain}>{t('modeExplanation')}</UiButton>
      <UiButton type="button" variant="ghost" className="py-[5px] px-1.5 min-h-7" aria-label={`${t('howToUse')}: ${name}`}
        onClick={howTo}>{t('howToUse')}</UiButton>
    </div>
  )
}

/** Render the roster with its default, mode help, and composition viewer.
 * @param props Settings actions, snapshot hooks and localized text.
 * @returns The preset settings section.
 */
export function AgentPresetSection({
  useAgentPresetSection, load, view, closeView, makeDefault, useDeveloperTools, t,
}: AgentPresetSectionProps) {
  const state = useAgentPresetSection(value => value)
  const developerTools = useDeveloperTools(enabled => enabled)
  const [guide, setGuide] = useState<{
    content: NonNullable<ReturnType<typeof presetGuide>>
    page: PresetGuidePage
  } | null>(null)
  const viewTrigger = useRef<HTMLButtonElement | null>(null)
  const closeViewOnUnmount = useRef(closeView)
  useEffect(() => { void load() }, [load])
  useLayoutEffect(() => { closeViewOnUnmount.current = closeView }, [closeView])
  useEffect(() => () => { closeViewOnUnmount.current() }, [])
  const closeViewer = useCallback((): void => { closeView(); viewTrigger.current?.focus() }, [closeView])
  const closeGuide = useCallback((): void => { setGuide(null) }, [])
  const showGuide = useCallback((content: NonNullable<ReturnType<typeof presetGuide>>, page: PresetGuidePage): void => {
    setGuide({ content, page })
  }, [])
  const viewKeyDown = useCallback((event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      closeViewer()
    } else trapPresetReaderTab(event)
  }, [closeViewer])
  const viewed = state.view
  const viewedRow = viewed === null ? undefined : state.rows.find(row => row.id === viewed.id)
  const viewedTitle = viewed === null ? '' : viewedRow === undefined ? viewed.title : presetDisplayText(viewedRow, t).name
  return <section className="flex flex-col gap-6 text-foreground [&>section+section]:mt-2">
    <div className="flex flex-col gap-1">
      <h2 className="m-0 text-2xl font-normal leading-8">{t('nav')}</h2>
      <p className="m-0 text-sm text-muted-foreground leading-5.5">{t('sectionIntro')}</p>
    </div>
    {state.error === null ? null : <p className="m-0 text-xs text-destructive" role="alert">{state.error}</p>}
    {([true, false] as const).map((builtIn) => {
      const rows = state.rows.filter(row => isBuiltInPreset(row) === builtIn
        && (developerTools || !requiresCodingTools(row)))
      if (rows.length === 0) return null
      return <section key={String(builtIn)} className="flex flex-col gap-2.5">
        <h3 className="m-0 text-sm font-medium leading-5 text-foreground">{t(builtIn ? 'builtInGroup' : 'customGroup')}</h3>
        <ul className="list-none m-0 p-0">
          {rows.map((row) => {
            const display = presetDisplayText(row, t)
            const help = presetGuide(row.id, builtIn ? 'system' : 'user')
            const selectionAction = row.broken !== undefined ? t('brokenBadge')
              : t(row.isDefault ? 'inUse' : 'setDefault')
            const buttonHandlers = { onClick: () => { if (row.broken === undefined) void makeDefault(row.id) } }
            const viewHandlers = {
              onClick: (event) => { viewTrigger.current = event.currentTarget; void view(row.id) },
            } satisfies React.ComponentProps<typeof UiButton>
            return <li key={row.id} data-agent-preset-id={row.id} className="flex flex-wrap items-center gap-y-2 gap-x-4 py-[14px] border-0 border-t border-solid border-t-border">
              <UiButton variant="ghost" size="sm" type="button" className="group/card-main flex h-auto min-w-0 max-w-full flex-[1_1_300px] shrink flex-col items-stretch justify-start gap-1 p-0 text-left font-normal whitespace-normal disabled:cursor-default aria-disabled:cursor-default" aria-pressed={row.isDefault}
                disabled={row.isDefault || (row.broken === undefined && state.saving)}
                aria-disabled={row.broken !== undefined} aria-label={`${selectionAction}: ${display.name}`} title={selectionAction}
                {...buttonHandlers}>
                <span className="flex items-start gap-3 relative">
                  <span className="flex-1 min-w-0 flex items-center gap-1.5">
                    <span className="min-w-0 text-base font-semibold leading-[1.4] overflow-hidden text-ellipsis whitespace-nowrap group-enabled/card-main:group-not-aria-disabled/card-main:group-hover/card-main:text-primary" title={display.name}>{display.name}</span>
                    {row.broken === undefined ? null : <span className="group/broken rounded-full  py-px px-2 text-xs leading-4 whitespace-nowrap font-medium bg-destructive text-card">
                      {t('brokenBadge')}<span className="absolute top-[calc(100%+6px)] left-0 z-[1] w-max max-w-full py-1.5 px-2 rounded-sm bg-foreground text-card text-xs font-normal leading-[1.5] text-left whitespace-pre-line [overflow-wrap:anywhere] opacity-0 pointer-events-none transition-opacity duration-120 group-focus-visible/card-main:opacity-100 group-hover/broken:opacity-100" aria-hidden="true">{row.broken}</span>
                    </span>}
                    <Tag tone={row.isDefault ? 'solid' : 'outline'}>
                      {row.isDefault ? t('inUse') : t(builtIn ? 'builtInGroup' : 'customGroup')}
                    </Tag>
                  </span>
                  <code className="shrink-0 max-w-[35%] font-[family-name:var(--font-mono,ui-monospace,SFMono-Regular,Menlo,monospace)] text-xs leading-5 text-muted-foreground overflow-hidden text-ellipsis whitespace-nowrap" title={row.id}>{row.id}</code>
                </span>
                <CardDescription text={display.description ?? t('noDescription')} />
                {row.broken === undefined ? null : <span className="absolute w-px h-px overflow-hidden [clip:rect(0_0_0_0)] whitespace-nowrap [@media(hover:none)]:static [@media(hover:none)]:block [@media(hover:none)]:w-auto [@media(hover:none)]:h-auto [@media(hover:none)]:overflow-visible [@media(hover:none)]:[clip:auto] [@media(hover:none)]:whitespace-normal" role="alert">{row.broken}</span>}
              </UiButton>
              <div className="flex items-center flex-wrap justify-end gap-0.5 ml-auto">
                {help === undefined ? null : (
                  <PresetHelpButtons help={help} name={display.name} t={t} showGuide={showGuide} />
                )}
                {/* Reading the declaration is the one thing this page offers
                  beyond choosing: a broken preset's YAML is also where its
                  diagnostic points, so the viewer stays available for it. */}
                <UiButton variant="ghost" size="icon-sm" type="button" className="relative appearance-none inline-flex items-center after:content-[attr(data-tip)] after:absolute after:bottom-[calc(100%+6px)] after:left-1/2 after:-translate-x-1/2 after:py-[3px] after:px-2 after:rounded-sm after:bg-foreground after:text-card after:text-xs after:leading-4 after:whitespace-nowrap after:opacity-0 after:pointer-events-none after:transition-opacity after:duration-120 focus-visible:after:opacity-100 hover:after:opacity-100" data-tip={t('view')} aria-label={`${t('view')}: ${display.name}`}
                  {...viewHandlers}>
                  <IconBrowseOutlineRegular />
                </UiButton>
              </div>
            </li>
          })}
        </ul>
      </section>
    })}
    {guide === null ? null : <PresetGuideDialog guide={guide.content} initialPage={guide.page} t={t} onClose={closeGuide} />}
    <Dialog open={viewed !== null} onOpenChange={closeViewer}>
      <DialogContent aria-label={viewed === null ? '' : `${t('view')} · ${viewedTitle}`} aria-describedby={undefined} closeLabel={t('close')} onKeyDownCapture={viewKeyDown} className="flex max-h-[calc(100dvh-48px)] flex-col overflow-hidden w-[min(720px,100%)]">
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
          <DialogHeader className="pr-6">
            <DialogTitle>{viewed === null ? '' : `${t('view')} · ${viewedTitle}`}</DialogTitle>
          </DialogHeader>
          <div>
            {viewed === null ? null : <pre className="m-0 p-3 max-h-[min(60vh,560px)] overflow-auto border border-solid border-border rounded-lg bg-popover text-muted-foreground font-[family-name:var(--font-mono,ui-monospace,SFMono-Regular,Menlo,monospace)] text-sm leading-[1.5] whitespace-pre [tab-size:2] ">{viewed.content}</pre>}
          </div>
        </div>
        <DialogFooter><UiButton type="button" variant="outline" autoFocus onClick={closeViewer}>{t('close')}</UiButton></DialogFooter>
      </DialogContent>
    </Dialog>
  </section>
}
