/** Slot and Factory declaration tree with page-linked selection, picking, and details. */

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'
import {
  ResizablePanelGroup, ResizableHandle, ResizablePanel, useResizablePanelRef,
  TooltipContent, TooltipTrigger, UiTooltip, UiButton, CollapsibleContent, Collapsible, CollapsibleTrigger,
  IconChevronDownOutlineRegular, IconChevronRightOutlineRegular, JsonTree, IconCursorOutlineRegular, IconInspectOutlineRegular,
  IconScreenshotOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { JsonTreeLabels } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type {
  HostObservable, InjectFace, LiveCompositionNode, LiveSlotNode, PropsLocale,
} from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type { DevtoolsTabProps } from '@deepseek-ai/dsh-experimental-inspector/client'
import {
  SlotHighlightController, SlotOverlayController, SlotPickerSession,
  revealOccurrence, sampleRenderedTargets, selectorOf, type SlotOccurrence, type SlotTarget,
} from './slot-dom.ts'
import { inspectProps } from './inspect-value.ts'
import { readOccurrenceDetails } from './react-occurrence.ts'
import css from './slot-inspector.styles.ts'

/** Injection face of the Slot inspector tab. */
export interface SlotInspectorInjected {
  readonly hooks: {
    /** Live declaration topology. */
    readonly tree: HostObservable<readonly LiveCompositionNode[]>
  }
}

/** Props of the Slot inspector tab. */
export type SlotInspectorProps =
  & DevtoolsTabProps
  & InjectFace<SlotInspectorInjected>
  & PropsLocale<'slotInspector'>

interface TreeModel {
  readonly roots: readonly LiveCompositionNode[]
  readonly nodes: ReadonlyMap<string, LiveCompositionNode>
  readonly parents: ReadonlyMap<string, string>
  readonly children: ReadonlyMap<string, readonly LiveCompositionNode[]>
}

interface TreeRow {
  readonly key: string
  readonly node: LiveCompositionNode
  readonly depth: number
}

function identityOf(node: LiveCompositionNode): string {
  return `${node.type}:${node.name}`
}

const EMPTY_OCCURRENCES: readonly SlotOccurrence[] = []

function sameOccurrences(left: readonly SlotOccurrence[], right: readonly SlotOccurrence[]): boolean {
  if (left.length !== right.length) return false
  return left.every((occurrence, index) => {
    const next = right[index]
    return next !== undefined && occurrence.element === next.element && occurrence.plugin === next.plugin
  })
}

function targetOf(node: LiveCompositionNode): SlotTarget {
  return { type: node.type, name: node.name }
}

function modelOf(nodes: readonly LiveCompositionNode[]): TreeModel {
  const compareNames = (left: LiveCompositionNode, right: LiveCompositionNode): number => {
    if (left.name < right.name) return -1
    if (left.name > right.name) return 1
    if (left.type < right.type) return -1
    if (left.type > right.type) return 1
    return 0
  }
  const orderChildren = (children: readonly LiveCompositionNode[]): LiveCompositionNode[] =>
    [...children].sort(compareNames)
  const roots = [
    ...nodes.filter(node => node.type !== 'factory'),
    ...nodes.filter(node => node.type === 'factory').sort(compareNames),
  ]
  const byKey = new Map<string, LiveCompositionNode>()
  const parents = new Map<string, string>()
  const orderedChildren = new Map<string, readonly LiveCompositionNode[]>()
  const visit = (siblings: readonly LiveCompositionNode[], parent: string | undefined): void => {
    for (const node of siblings) {
      const key = identityOf(node)
      byKey.set(key, node)
      if (parent !== undefined) parents.set(key, parent)
      const ordered = orderChildren(node.children)
      orderedChildren.set(key, ordered)
      visit(ordered, key)
    }
  }
  visit(roots, undefined)
  return { roots, nodes: byKey, parents, children: orderedChildren }
}

function pathTo(model: TreeModel, key: string): string[] {
  if (!model.nodes.has(key)) return []
  const path: string[] = [key]
  let current = model.parents.get(key)
  while (current !== undefined) {
    path.unshift(current)
    current = model.parents.get(current)
  }
  return path
}

function expandedPath(previous: ReadonlySet<string>, path: readonly string[]): ReadonlySet<string> {
  if (path.length === 0 || path.every(part => previous.has(part))) return previous
  const next = new Set(previous)
  for (const part of path) next.add(part)
  return next
}

function rowsOf(model: TreeModel, expanded: ReadonlySet<string>): TreeRow[] {
  const rows: TreeRow[] = []
  const visit = (children: readonly LiveCompositionNode[], depth: number): void => {
    for (const node of children) {
      const key = identityOf(node)
      rows.push({ key, node, depth })
      if (node.children.length > 0 && expanded.has(key)) visit(model.children.get(key) ?? [], depth + 1)
    }
  }
  visit(model.roots, 0)
  return rows
}

function packageNameOf(plugin: string | undefined): string | undefined {
  return plugin === undefined ? undefined : plugin.split('/').at(-1)
}

function typeLabel(t: SlotInspectorProps['t'], node: LiveCompositionNode): string {
  return node.type === 'factory' ? t('details.factory') : t('details.slot')
}

function DetailRow({ label, value }: { readonly label: string; readonly value: string }): ReactNode {
  return (
    <div className={css.detailRow}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}

function occupantKey(value: {
  readonly id?: string
  readonly key?: string
  readonly order?: number
  readonly priority: number
}): string {
  return JSON.stringify([value.id ?? null, value.key ?? null, value.order ?? null, value.priority])
}

function OccupantRow({
  occupant, module, t,
}: {
  readonly occupant: LiveSlotNode['occupants'][number]
  readonly module: string | undefined
  readonly t: SlotInspectorProps['t']
}): ReactNode {
  let identity = '—'
  if (occupant.id !== undefined) identity = `id: ${occupant.id}`
  else if (occupant.key !== undefined) identity = `key: ${occupant.key}`
  return (
    <li className={css.occupant} data-active={occupant.active}>
      <code className={css.occupantIdentity}>{identity}</code>
      {module !== undefined && <span className={css.occupantMeta} title={module}>{module}</span>}
      {occupant.registrant !== undefined && (
        <span className={css.occupantMeta} title={occupant.registrant}>{occupant.registrant}</span>
      )}
      <span className={css.occupantMeta}>
        {t('details.order')} {occupant.order ?? 0} · {t('details.priority')} {occupant.priority}
      </span>
      <span className={occupant.active ? css.activeBadge : css.shadowedBadge}>
        {occupant.active ? t('details.active') : t('details.shadowed')}
      </span>
    </li>
  )
}

function jsonTreeLabels(t: SlotInspectorProps['t']): JsonTreeLabels {
  return {
    copied: t('copied'),
    copyValue: t('copy.value'),
    collapseNode: t('collapse'),
    copyJson: t('copy.json'),
    expandNode: t('expand'),
    copyPath: t('copy.path'),
    copyPrettyJson: t('copy.prettyJson'),
    copyFailed: t('copy.failed'),
    copyCompactJson: t('copy.compactJson'),
    copyButtonTitle: action => t('copy.optionsHint', { action }),
  }
}

function PropsDisclosure({
  label, value, t, open = false,
}: {
  readonly label: string
  readonly value: Readonly<object>
  readonly t: SlotInspectorProps['t']
  readonly open?: boolean
}): ReactNode {
  const data = useMemo(() => inspectProps(value), [value])
  const labels = useMemo(() => jsonTreeLabels(t), [t])
  return (
    <Collapsible className={css.propDisclosure} defaultOpen={open}>
      <CollapsibleTrigger type="button" className={css.propSummary}>{label}</CollapsibleTrigger>
      <CollapsibleContent>
        <div className={css.propTree}>
          <JsonTree
            data={data}
            label={label}
            labels={labels}
            copyable={false}
            collapsedStringLines={2}
          />
        </div>
      </CollapsibleContent>
    </Collapsible>
  )
}

const OccurrenceDetailsView = memo(function OccurrenceDetailsView({
  occurrence, revision, t,
}: {
  readonly occurrence: SlotOccurrence
  readonly revision: readonly LiveCompositionNode[]
  readonly t: SlotInspectorProps['t']
}): ReactNode {
  const [details, setDetails] = useState(() => readOccurrenceDetails(occurrence.element))
  useLayoutEffect(() => {
    setDetails(readOccurrenceDetails(occurrence.element))
  }, [occurrence, revision])
  if (details === undefined) {
    return <p className={css.sectionEmpty}>{t('details.runtimeUnavailable')}</p>
  }
  return (
    <div className={css.occurrenceDetails} data-slot-inspector-occurrence-details="">
      <dl className={css.detailList}>
        {details.ownerModule !== undefined && (
          <DetailRow label={t('details.ownerModule')} value={details.ownerModule} />
        )}
        {details.type === 'factory' && (
          <>
            <DetailRow label={t('details.module')} value={details.module ?? '—'} />
            <DetailRow label={t('details.registrant')} value={details.registrant ?? '—'} />
          </>
        )}
      </dl>
      {details.type === 'slot' && (
        details.entries.length === 0
          ? <p className={css.sectionEmpty}>{t('details.noEntry')}</p>
          : details.entries.map((entry, index) => (
            <section className={css.occurrenceEntry} key={index}>
              <h4 className={css.entryTitle}>{t('details.entry')} #{index + 1}</h4>
              <dl className={css.detailList}>
                <DetailRow label={t('details.id')} value={entry.id ?? '—'} />
                {entry.key !== undefined && <DetailRow label={t('details.key')} value={entry.key} />}
                <DetailRow label={t('details.plugin')} value={entry.module ?? '—'} />
                <DetailRow label={t('details.registrant')} value={entry.registrant ?? '—'} />
                {entry.order !== undefined && (
                  <DetailRow label={t('details.order')} value={String(entry.order)} />
                )}
                <DetailRow label={t('details.priority')} value={String(entry.priority)} />
              </dl>
            </section>
          ))
      )}
      <PropsDisclosure label={t('details.renderProps')} value={details.renderProps} t={t} open />
    </div>
  )
})

const OccurrenceRow = memo(function OccurrenceRow({
  occurrence, index, target, selected, expanded, revision, onToggle, onLocate, t,
}: {
  readonly occurrence: SlotOccurrence
  readonly index: number
  readonly target: SlotTarget
  readonly selected: boolean
  readonly expanded: boolean
  readonly revision: readonly LiveCompositionNode[]
  readonly onToggle: (element: HTMLElement) => void
  readonly onLocate: (element: HTMLElement) => void
  readonly t: SlotInspectorProps['t']
}): ReactNode {
  const handleButtonClick = useCallback(() => { onToggle(occurrence.element) }, [onToggle, occurrence])
  const revealHandlers = { onClick: () => { onLocate(occurrence.element) } } satisfies React.ComponentProps<typeof UiButton>
  return (
    <li className={css.occurrenceItem}>
      <div className={css.occurrenceRow}>
        <UiButton variant="ghost" size="sm"
          type="button"
          className={css.occurrence}
          data-slot-occurrence=""
          aria-pressed={selected}
          aria-expanded={expanded}
          onClick={handleButtonClick}>
          <span className={css.occurrenceChevron} aria-hidden="true">
            {expanded
              ? <IconChevronDownOutlineRegular />
              : <IconChevronRightOutlineRegular />}
          </span>
          <span className={css.occurrenceIndex}>#{index + 1}</span>
          <code className={css.selector}>{selectorOf(target)}</code>
          {occurrence.plugin !== undefined && (
            <span className={css.occurrencePlugin}>{packageNameOf(occurrence.plugin)}</span>
          )}
        </UiButton>
        <UiTooltip>
          <TooltipTrigger asChild>
            <UiButton variant="ghost" size="icon-sm"
              type="button"
              className={css.occurrenceLocate}
              data-slot-occurrence-locate=""
              aria-label={t('action.reveal')}
              {...revealHandlers}>
              <IconInspectOutlineRegular size={13} />
            </UiButton>
          </TooltipTrigger>
          <TooltipContent side="left" portal>{t('action.reveal')}</TooltipContent>
        </UiTooltip>
      </div>
      {expanded && <OccurrenceDetailsView occurrence={occurrence} revision={revision} t={t} />}
    </li>
  )
})

function DetailsPane({
  node, occurrences, target, selectedOccurrence, expandedOccurrences, revision, onToggle, onLocate, t,
}: {
  readonly node: LiveCompositionNode | undefined
  readonly occurrences: readonly SlotOccurrence[]
  readonly target: SlotTarget | undefined
  readonly selectedOccurrence: Element | undefined
  readonly expandedOccurrences: ReadonlySet<Element>
  readonly revision: readonly LiveCompositionNode[]
  readonly onToggle: (element: HTMLElement) => void
  readonly onLocate: (element: HTMLElement) => void
  readonly t: SlotInspectorProps['t']
}): ReactNode {
  const occupantModules = useMemo(() => {
    if (node?.type !== 'slot') return new Map<string, string>()
    const occupantCounts = new Map<string, number>()
    for (const occupant of node.occupants) {
      const key = occupantKey(occupant)
      occupantCounts.set(key, (occupantCounts.get(key) ?? 0) + 1)
    }
    const result = new Map<string, string>()
    const conflicts = new Set<string>()
    for (const occurrence of occurrences) {
      const details = readOccurrenceDetails(occurrence.element)
      if (details?.type !== 'slot') continue
      for (const entry of details.entries) {
        if (entry.module === undefined) continue
        const key = occupantKey(entry)
        if (occupantCounts.get(key) !== 1) continue
        const previous = result.get(key)
        if (previous !== undefined && previous !== entry.module) {
          conflicts.add(key)
          continue
        }
        result.set(key, entry.module)
      }
    }
    for (const key of conflicts) result.delete(key)
    return result
  }, [node, occurrences])
  if (node === undefined || target === undefined) {
    return (
      <div className={css.detailsEmpty}>
        <span className={css.detailsEmptyTitle}>{t('details.title')}</span>
        <span>{t('details.empty')}</span>
      </div>
    )
  }
  const isSlot = node.type === 'slot'
  return (
    <aside className={css.details} aria-label={t('details.title')}>
      <header className={css.detailsHeader}>
        <span className={css.typeBadge} data-type={node.type}>{typeLabel(t, node)}</span>
        <code className={css.detailsName}>{node.name}</code>
      </header>
      <div className={css.detailsScroller}>
        <section className={css.detailSection}>
          <h3 className={css.sectionTitle}>{t('details.declaration')}</h3>
          <dl className={css.detailList}>
            <DetailRow label={t('details.kind')} value={isSlot ? node.kind : t('details.factory')} />
            <DetailRow label={t('details.scope')} value={node.scope} />
            {isSlot
              ? <DetailRow label={t('details.declaredBy')} value={node.declaredBy ?? '—'} />
              : <DetailRow label={t('details.registrant')} value={node.registrant ?? '—'} />}
            <DetailRow label={t('details.children')} value={String(node.children.length)} />
          </dl>
        </section>
        {isSlot && (
          <section className={css.detailSection}>
            <h3 className={css.sectionTitle}>
              {t('details.occupants')}
              <span className={css.countBadge}>{node.occupants.length}</span>
            </h3>
            {node.occupants.length === 0
              ? <p className={css.sectionEmpty}>{t('details.noOccupants')}</p>
              : (
                <ul className={css.occupants}>
                  {node.occupants.map((occupant, index) => (
                    <OccupantRow
                      key={`${occupant.id ?? ''}:${occupant.key ?? ''}:${index}`}
                      occupant={occupant}
                      module={occupant.active ? occupantModules.get(occupantKey(occupant)) : undefined}
                      t={t}
                    />
                  ))}
                </ul>
              )}
          </section>
        )}
        <section className={css.detailSection}>
          <h3 className={css.sectionTitle}>
            {t('details.dom')}
            <span className={css.countBadge}>{occurrences.length}</span>
          </h3>
          {occurrences.length === 0
            ? <p className={css.sectionEmpty}>{t('details.notRendered')}</p>
            : (
              <ul className={css.occurrences}>
                {occurrences.map((occurrence, index) => (
                  <OccurrenceRow
                    key={index}
                    occurrence={occurrence}
                    index={index}
                    target={target}
                    selected={selectedOccurrence === occurrence.element}
                    expanded={expandedOccurrences.has(occurrence.element)}
                    revision={revision}
                    onToggle={onToggle}
                    onLocate={onLocate}
                    t={t}
                  />
                ))}
              </ul>
            )}
        </section>
      </div>
    </aside>
  )
}

/**
 * Render the Slot declaration tree and its page-linked selection tools.
 * @param props - Tree source, injected locale, and runtime shares.
 * @returns The tab body.
 */
export function SlotInspectorView(props: SlotInspectorProps): ReactNode {
  const tree = props.useTree(value => value)
  const model = useMemo(() => modelOf(tree), [tree])
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set(['slot:root']))
  const [selected, setSelected] = useState<string>()
  const [selectedOccurrence, setSelectedOccurrence] = useState<Element>()
  const [expandedOccurrences, setExpandedOccurrences] = useState<ReadonlySet<Element>>(() => new Set())
  const [hovered, setHovered] = useState<string>()
  const [picking, setPicking] = useState(false)
  const [pickedHover, setPickedHover] = useState<{ readonly target: SlotTarget; readonly anchor: Element }>()
  const [boxes, setBoxes] = useState(false)
  const [highlighter] = useState(() => new SlotHighlightController())
  const [overlay] = useState(() => new SlotOverlayController())
  const treePanel = useResizablePanelRef()
  const resizeTreeByKey = useCallback((event: KeyboardEvent) => {
    const panel = treePanel.current
    if (!panel || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return
    event.preventDefault()
    event.stopPropagation()
    panel.resize(`${panel.getSize().asPercentage + (event.key === 'ArrowLeft' ? -2 : 2)}%`)
  }, [treePanel])
  const selectTargetRef = useRef<(target: SlotTarget, flash: boolean) => void>(() => undefined)
  const rowRefs = useRef(new Map<string, HTMLElement>())
  const focusedSelection = useRef<string | undefined>(undefined)
  const occurrencesRef = useRef<{ readonly targetKey: string | undefined; readonly list: readonly SlotOccurrence[] }>({
    targetKey: undefined,
    list: EMPTY_OCCURRENCES,
  })

  const selectedNode = selected === undefined ? undefined : model.nodes.get(selected)
  const selectedTarget = useMemo(
    () => selectedNode === undefined ? undefined : targetOf(selectedNode),
    [selectedNode],
  )
  const hoveredNode = hovered === undefined ? undefined : model.nodes.get(hovered)
  const hoveredTarget = useMemo(
    () => hoveredNode === undefined ? undefined : targetOf(hoveredNode),
    [hoveredNode],
  )
  const selectedKeyForOccurrences = selectedTarget === undefined
    ? undefined
    : `${selectedTarget.type}:${selectedTarget.name}`
  const renderedSample = sampleRenderedTargets(selectedKeyForOccurrences)
  const sampledOccurrences = renderedSample.occurrences
  let selectedOccurrences: readonly SlotOccurrence[]
  if (occurrencesRef.current.targetKey === selectedKeyForOccurrences
    && sameOccurrences(occurrencesRef.current.list, sampledOccurrences)) {
    selectedOccurrences = occurrencesRef.current.list
  } else {
    selectedOccurrences = sampledOccurrences
    occurrencesRef.current = { targetKey: selectedKeyForOccurrences, list: sampledOccurrences }
  }
  const rows = useMemo(() => rowsOf(model, expanded), [model, expanded])

  const selectTarget = useCallback((target: SlotTarget, flash: boolean): void => {
    const key = `${target.type}:${target.name}`
    setSelectedOccurrence(undefined)
    setExpandedOccurrences(new Set())
    setSelected(key)
    setExpanded(previous => expandedPath(previous, pathTo(model, key)))
    if (flash) highlighter.flash(target)
  }, [model, highlighter])
  selectTargetRef.current = selectTarget

  useEffect(() => {
    const root = document.documentElement.classList
    const classes = css.inspectorDocument.split(/\s+/)
    root.add(...classes)
    return () => { root.remove(...classes) }
  }, [])
  useEffect(() => () => { highlighter.dispose() }, [highlighter])
  useEffect(() => {
    overlay.start()
    return () => { overlay.dispose() }
  }, [overlay])
  useEffect(() => {
    overlay.setScene({
      boxes,
      hover: picking ? pickedHover?.target : hoveredTarget,
      ...(picking && pickedHover !== undefined ? { hoverAnchor: pickedHover.anchor } : {}),
      selected: picking ? undefined : selectedTarget,
      selectedAnchor: picking ? undefined : selectedOccurrence,
    })
  }, [overlay, boxes, picking, pickedHover, hoveredTarget, selectedTarget, selectedOccurrence])

  useEffect(() => {
    const elements = new Set<Element>(selectedOccurrences.map(occurrence => occurrence.element))
    setExpandedOccurrences((previous) => {
      const next = new Set([...previous].filter(element => elements.has(element)))
      return next.size === previous.size ? previous : next
    })
    if (selectedOccurrence !== undefined && !elements.has(selectedOccurrence)) {
      setSelectedOccurrence(undefined)
    }
  }, [selectedOccurrence, selectedOccurrences])

  useEffect(() => {
    if (!picking) return
    setPickedHover(undefined)
    const session = new SlotPickerSession({
      onHover: setPickedHover,
      onPick: (target) => {
        selectTargetRef.current(target, true)
        setPicking(false)
      },
      onCancel: () => { setPicking(false) },
    })
    session.start()
    return () => { session.dispose() }
  }, [picking])

  useEffect(() => {
    if (selected === undefined) {
      setSelectedOccurrence(undefined)
      setExpandedOccurrences(new Set())
      focusedSelection.current = undefined
      return
    }
    if (model.nodes.size > 0 && !model.nodes.has(selected)) {
      setSelected(undefined)
      setSelectedOccurrence(undefined)
      setExpandedOccurrences(new Set())
      focusedSelection.current = undefined
      return
    }
    if (focusedSelection.current === selected) return
    const row = rowRefs.current.get(selected)
    if (row === undefined) return
    focusedSelection.current = selected
    row.focus({ preventScroll: true })
    if (typeof row.scrollIntoView === 'function') row.scrollIntoView({ block: 'nearest' })
  }, [expanded, model, selected])

  const toggle = useCallback((key: string): void => {
    const collapsing = expanded.has(key)
    setExpanded((previous) => {
      const next = new Set(previous)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
    if (!collapsing || selected === undefined) return
    let parent = model.parents.get(selected)
    while (parent !== undefined) {
      if (parent === key) {
        setSelected(key)
        setSelectedOccurrence(undefined)
        setExpandedOccurrences(new Set())
        return
      }
      parent = model.parents.get(parent)
    }
  }, [expanded, model, selected])

  const togglePicking = useCallback((): void => {
    setHovered(undefined)
    setPicking(value => !value)
  }, [])
  const toggleBoxes = useCallback((): void => {
    setBoxes(value => !value)
  }, [])

  const toggleOccurrence = useCallback((element: HTMLElement): void => {
    setSelectedOccurrence(element)
    setExpandedOccurrences((previous) => {
      const next = new Set(previous)
      if (next.has(element)) next.delete(element)
      else next.add(element)
      return next
    })
  }, [])

  const locateOccurrence = useCallback((element: HTMLElement): void => {
    if (selectedTarget === undefined) return
    setSelectedOccurrence(element)
    if (revealOccurrence(selectedTarget, element)) {
      highlighter.flash(selectedTarget, element)
      return
    }
    setSelectedOccurrence(undefined)
    setExpandedOccurrences(new Set())
  }, [selectedTarget, highlighter])

  const rowKeyDown = (event: KeyboardEvent<HTMLDivElement>, index: number): void => {
    const row = rows[index]
    if (row === undefined) return
    const move = (nextIndex: number): void => {
      const next = rows[nextIndex]
      if (next !== undefined) {
        selectTarget(targetOf(next.node), false)
        event.preventDefault()
      }
    }
    switch (event.key) {
      case 'ArrowDown':
        move(index + 1)
        break
      case 'ArrowUp':
        move(index - 1)
        break
      case 'Home':
        move(0)
        break
      case 'End':
        move(rows.length - 1)
        break
      case 'ArrowRight':
        if (row.node.children.length > 0) {
          if (!expanded.has(row.key)) toggle(row.key)
          else {
            const next = rows[index + 1]
            if (next !== undefined) selectTarget(targetOf(next.node), false)
          }
          event.preventDefault()
        }
        break
      case 'ArrowLeft': {
        if (row.node.children.length > 0 && expanded.has(row.key)) {
          event.preventDefault()
          toggle(row.key)
        } else {
          const parentKey = model.parents.get(row.key)
          const parent = parentKey === undefined ? undefined : model.nodes.get(parentKey)
          if (parent !== undefined) {
            event.preventDefault()
            selectTarget(targetOf(parent), false)
          }
        }
        break
      }
      case 'Enter':
      case ' ':
        event.preventDefault()
        selectTarget(targetOf(row.node), true)
        break
      default:
        break
    }
  }

  let statusText: string | undefined
  if (picking) statusText = props.t('picker.instructions')
  else if (selectedTarget !== undefined && selectedOccurrences.length === 0) statusText = props.t('status.notMounted')
  const visibleSelection = selected !== undefined && rows.some(row => row.key === selected) ? selected : undefined

  return (
    <section
      className={css.root}
      data-slot-inspector-panel=""
      aria-label={props.t('tab.title')}
    >
      <div className={css.toolbar} role="toolbar" aria-label={props.t('tree.label')}>
        <UiTooltip>
          <TooltipTrigger asChild>
            <UiButton type="button" variant="ghost" size="icon-sm"
              className={css.iconButton}
              aria-label={props.t('action.pick')}
              aria-pressed={picking}
              onClick={togglePicking}><IconCursorOutlineRegular size={14} /></UiButton>
          </TooltipTrigger>
          <TooltipContent side="bottom" portal>{props.t('action.pick')}</TooltipContent>
        </UiTooltip>
        <UiTooltip>
          <TooltipTrigger asChild>
            <UiButton type="button" variant="ghost" size="icon-sm"
              className={css.iconButton}
              aria-label={props.t('action.boxes')}
              aria-pressed={boxes}
              onClick={toggleBoxes}><IconScreenshotOutlineRegular size={14} /></UiButton>
          </TooltipTrigger>
          <TooltipContent side="bottom" portal>{props.t('action.boxes')}</TooltipContent>
        </UiTooltip>
        {statusText !== undefined && <span className={css.status} role="status">{statusText}</span>}
      </div>
      <ResizablePanelGroup orientation="horizontal" className={css.workspace}>
        <ResizablePanel panelRef={treePanel} className={css.treePane} defaultSize="56%" minSize="20%" maxSize="75%">
          <div className={css.scroller}>
            {rows.length === 0
              ? <div className={css.empty}>{props.t('tree.empty')}</div>
              : (
                <div className={css.tree} role="tree" aria-label={props.t('tree.label')}>
                  {rows.map((row, index) => {
                    const { node } = row
                    const hasChildren = node.children.length > 0
                    const open = expanded.has(row.key)
                    const toggleLabel = props.t(open ? 'tree.collapse' : 'tree.expand')
                    const disclosureIcon = open
                      ? <IconChevronDownOutlineRegular size={12} />
                      : <IconChevronRightOutlineRegular size={12} />
                    const buttonHandlers = {
                      onClick: (event) => {
                        event.stopPropagation()
                        toggle(row.key)
                      },
                    } satisfies React.ComponentProps<typeof UiButton>
                    const disclosure = hasChildren
                      ? (
                        <UiButton variant="ghost" size="sm"
                          type="button"
                          className={css.disclosure}
                          tabIndex={-1}
                          aria-label={toggleLabel}
                          {...buttonHandlers}>
                          {disclosureIcon}
                        </UiButton>
                      )
                      : <span className={css.disclosureSpacer} aria-hidden="true" />
                    const registrations = node.type === 'slot' ? node.occupants.length : undefined
                    const instances = renderedSample.counts.get(row.key) ?? 0
                    const registrationsLabel = registrations === undefined
                      ? undefined
                      : props.t('tree.registeredTitle', { count: String(registrations) })
                    const instancesLabel = props.t('tree.instancesTitle', { count: String(instances) })
                    return (
                      <div
                        key={row.key}
                        ref={(element) => {
                          if (element === null) rowRefs.current.delete(row.key)
                          else rowRefs.current.set(row.key, element)
                        }}
                        className={css.row}
                        role="treeitem"
                        aria-level={row.depth + 1}
                        aria-expanded={hasChildren ? open : undefined}
                        aria-selected={selected === row.key}
                        tabIndex={visibleSelection === row.key || (visibleSelection === undefined && index === 0) ? 0 : -1}
                        data-slot-tree-key={row.key}
                        data-kind={node.type}
                        style={{ '--tree-depth': String(row.depth) } as CSSProperties}
                        title={node.type === 'slot' ? node.declaredBy : node.registrant}
                        onMouseEnter={() => { setHovered(row.key) }}
                        onMouseLeave={() => {
                          setHovered(current => current === row.key ? undefined : current)
                        }}
                        onKeyDown={(event) => { rowKeyDown(event, index) }}
                        onClick={() => { selectTarget(targetOf(node), true) }}
                      >
                        {disclosure}
                        <span className={css.rowKind} data-kind={node.type}>
                          {node.type === 'factory' ? props.t('tree.factory') : node.kind}
                        </span>
                        <span className={css.name}>{node.name}</span>
                        <span className={css.counts}>
                          {registrations === undefined
                            ? null
                            : (
                              <span
                                className={css.count}
                                data-tree-count="registrations"
                                role="img"
                                title={registrationsLabel}
                                aria-label={registrationsLabel}
                              >
                                <span className={css.countLabel} aria-hidden="true">
                                  {props.t('tree.registeredShort')}
                                </span>
                                <span aria-hidden="true">{registrations}</span>
                              </span>
                            )}
                          <span
                            className={css.count}
                            data-tree-count="instances"
                            role="img"
                            title={instancesLabel}
                            aria-label={instancesLabel}
                          >
                            <span className={css.countLabel} aria-hidden="true">
                              {props.t('tree.instancesShort')}
                            </span>
                            <span aria-hidden="true">{instances}</span>
                          </span>
                        </span>
                        <span className={css.meta}>{node.scope}</span>
                      </div>
                    )
                  })}
                </div>
              )}
          </div>
        </ResizablePanel>
        <ResizableHandle aria-label={props.t('tree.resize')} disableDoubleClick onKeyDownCapture={resizeTreeByKey} />
        <ResizablePanel className={css.detailsPane}>
          <DetailsPane
            node={selectedNode}
            occurrences={selectedOccurrences}
            target={selectedTarget}
            selectedOccurrence={selectedOccurrence}
            expandedOccurrences={expandedOccurrences}
            revision={tree}
            onToggle={toggleOccurrence}
            onLocate={locateOccurrence}
            t={props.t}
          />
        </ResizablePanel>
      </ResizablePanelGroup>
    </section>
  )
}
