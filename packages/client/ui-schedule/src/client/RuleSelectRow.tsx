/** The existing task rule menu treatment shared by target and timing fields. */
import { useCallback, useId, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { UiButton, UiInput, IconChevronDownOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { TextSearchIndex } from '@deepseek-ai/dsh-util-text-search'
import { TaskMenu } from './TaskMenu.tsx'
import type { TaskMenuEntry } from './TaskMenu.tsx'
import { zoneChoices, zoneName } from './schedule-format.ts'
import { loadRecentTimeZones, rememberTimeZone } from './recent-time-zones.ts'
import { ruleLabel } from './task-styles.ts'

/** A labelled menu row using the current task detail's trigger, portal, and keyboard behavior. */
export function RuleSelectRow({ label, value, current, items, disabled, onChange, onDismiss, header, listClassName }: {
  readonly label: string
  readonly value: string
  readonly current: string
  readonly items: readonly TaskMenuEntry[]
  readonly disabled: boolean
  readonly onChange: (value: string) => void
  readonly onDismiss?: () => void
  readonly header?: ReactNode
  readonly listClassName?: string | undefined
}): ReactNode {
  const [open, setOpen] = useState(false)
  const close = useCallback((): void => { setOpen(false); onDismiss?.() }, [onDismiss])
  const select = useCallback((id: string): void => { close(); onChange(id) }, [close, onChange])
  const handleButtonClick = useCallback(() => { if (open) close(); else setOpen(true) }, [open, close, setOpen])
  return <TaskMenu className="w-full" open={open && !disabled} onClose={close}
    items={items} selectedId={value} align="end" portal header={header} listClassName={listClassName}
    onSelect={select}
    anchor={<UiButton variant="ghost" size="sm" type="button" className="group flex h-auto min-h-12 w-full items-center justify-between gap-3 p-0 text-left font-normal leading-[1.6] disabled:cursor-default group-data-held/editor:disabled:text-foreground" disabled={disabled}
      aria-haspopup="menu" aria-expanded={open && !disabled} onClick={handleButtonClick}>
      <span className={ruleLabel}>{label}</span>{' '}
      <span className="flex min-h-8 min-w-0 items-center gap-1.5 rounded-md px-2 transition-colors
        group-enabled:group-hover:bg-accent group-focus-visible:outline-2 group-focus-visible:outline-offset-1
        group-focus-visible:outline-ring [&>svg]:flex-none [&>svg]:text-muted-foreground"><span className="min-w-0 truncate text-right">{current}</span>
        <IconChevronDownOutlineRegular /></span>
    </UiButton>} />
}

/** The current task detail's searchable, localized zone menu with recent choices. */
export function RuleZoneRow({ value, disabled, onChange, t }: PropsLocale<'schedule.manager'> & {
  readonly value: string
  readonly disabled: boolean
  readonly onChange: (value: string) => void
}): ReactNode {
  const systemZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const [query, setQuery] = useState('')
  const [recent, setRecent] = useState(() => loadRecentTimeZones(systemZone))
  const id = useId()
  const catalog = useMemo(() => {
    const byLabel = new Map<string, { id: string; label: string; zones: string[] }>()
    const at = Date.now()
    for (const zone of zoneChoices(value, systemZone, at)) {
      const label = zoneName(zone, systemZone, t, at)
      const existing = byLabel.get(label)
      if (existing === undefined) byLabel.set(label, { id: zone, label, zones: [zone] })
      else { existing.zones.push(zone); if (zone === value) existing.id = zone }
    }
    return [...byLabel.values()]
  }, [value, systemZone, t])
  // A row groups zones that share one label. The zone saved is the one the query
  // names, by the same matching that kept the row; the row's own id wins only
  // while the query names it or names no zone at all. The label answers query
  // terms that name no zone, such as a localized city name.
  const rowIndex = useMemo(() => new TextSearchIndex(
    catalog.map(item => ({ item, zones: new TextSearchIndex(item.zones, zone => ({ fuzzy: [zone, item.label] })) })),
    ({ item }) => ({ fuzzy: [...item.zones, item.label] }),
  ), [catalog])
  const searching = query.trim() !== ''
  const matches = rowIndex.search(query).map(({ item, zones }) => {
    if (!searching) return item
    const named = zones.search(query)
    return { ...item, id: named.includes(item.id) ? item.id : named[0] ?? item.id }
  })
  const recentItems = !searching ? recent.flatMap((zone) => {
    const item = catalog.find(item => item.zones.includes(zone))
    return item === undefined ? [] : [{ ...item, id: zone }]
  }).filter((item, index, items) => items.findIndex(candidate => candidate.label === item.label) === index) : []
  const available = matches.filter(item => !recentItems.some(recent => recent.label === item.label))
  const items: readonly TaskMenuEntry[] = recentItems.length === 0 ? available : available.length === 0 ? recentItems
    : [...recentItems, { type: 'separator', id: `${id}-recent` }, ...available]
  const dismiss = useCallback((): void => { setQuery('') }, [])
  const select = useCallback((zone: string): void => {
    setQuery('')
    setRecent(recent => rememberTimeZone(recent, zone))
    onChange(zone)
  }, [onChange])
  const zoneSearchHandlers = {
    onChange: (event) => { setQuery(event.target.value) },
  } satisfies React.ComponentProps<typeof UiInput>
  return <RuleSelectRow label={t('timing.zone')} value={value} current={zoneName(value, systemZone, t)} disabled={disabled}
    onDismiss={dismiss}
    items={items.length === 0 ? [{ id: `${id}-empty`, label: t('timing.zoneNoResults'), disabled: true }] : items}
    listClassName="w-max max-w-[min(360px,calc(100vw-24px))] h-[min(420px,calc(100dvh-48px))] max-h-[min(420px,calc(100dvh-48px))]! [&_[role=separator]]:mx-1 [&_[role=separator]]:my-1.5 [&_[role=separator]]:bg-input" header={<UiInput className="box-border w-full px-2 py-1.5 leading-5 pointer-coarse:text-base" type="search" value={query} data-menu-field=""
      placeholder={t('timing.zoneSearch')} aria-label={t('timing.zoneSearch')} {...zoneSearchHandlers} />}
    onChange={select} />
}
