/** Folded Conversation Views, plugin discovery while reachable, and creation. */
import { useCallback } from 'react'
import {
  TooltipContent,
  TooltipTrigger,
  UiTooltip,
  IconCheckOutlineRegular,
  IconPinOutlineRegular,
  IconPluginPinwheelOutlineRegular,
  IconPlusOutlineRegular,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@deepseek-ai/dsh-client-ui-components/client'
import type { HostObservable, InjectFace, PropsLocale, PropsRenderFactories, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'

/** Navigation region whose More menu hosts one registration. */
export type EntryRegion = 'sidebar' | 'conversation' | 'rightbar'

/** Region identity and footer actions injected into each registration. */
export interface EntryMenuInjected {
  /** Region of this registration; selects analytics attributes and the Creator prompt. */
  readonly region: EntryRegion
  readonly hooks: {
    /** Whether the Plugins page navigation service is present; the discovery row shows only while it is. */
    readonly pluginNavigation: HostObservable<boolean>
  }
  /** Open the Plugins main list. */
  readonly browsePlugins: () => void
  /** Start a Creator draft with this region's prompt without sending it. */
  readonly createPlugin: () => void
}

// The three region owners declare the same fields; the sidebar's slot names them.
type EntryMenuContentProps = PropsRuntime<'sidebar.panellist.actions'>
  & PropsRenderFactories & PropsLocale<'entryCustomization'> & InjectFace<EntryMenuInjected>

/** One entry the region's More menu lists. */
type EntryMenuEntry = EntryMenuContentProps['entries'][number]

/**
 * Render one listed entry with its open and pin actions bound to that entry.
 * @param props - the entry, its region, and the region's dismissal, open, pin, and icon rendering.
 * @returns the entry row.
 */
function EntryMenuRow({ entry, region, onDismiss, onOpen, onPinnedChange, t, renderFactorySlot }: {
  readonly entry: EntryMenuEntry
  readonly region: EntryRegion
  readonly onDismiss: EntryMenuContentProps['onDismiss']
  readonly onOpen: EntryMenuContentProps['onOpen']
  readonly onPinnedChange: EntryMenuContentProps['onPinnedChange']
  readonly t: EntryMenuContentProps['t']
  readonly renderFactorySlot: EntryMenuContentProps['renderFactorySlot']
}) {
  const open = useCallback((): void => { onDismiss(); onOpen(entry.id) }, [entry.id, onDismiss, onOpen])
  const pin = useCallback((): void => { onDismiss(); onPinnedChange(entry.id, true) }, [entry.id, onDismiss, onPinnedChange])
  return <div className={region === 'sidebar' ? 'group relative hover:[&>[role=menuitem]]:bg-accent' : undefined}>
    <DropdownMenuItem aria-current={entry.active === true ? 'page' : undefined} onSelect={open}>{region === 'sidebar' ? (
      <span className="inline-flex items-center justify-center size-4 flex-none" aria-hidden="true">
        {renderFactorySlot('sidebar.panel.icon', { id: entry.id, size: 16, active: entry.active === true })}
      </span>
    ) : undefined}
    <span className={region === 'sidebar' ? 'flex items-center gap-2 pr-7' : 'flex items-center gap-2'}>
      <span className="min-w-0 [overflow-wrap:anywhere] whitespace-normal">{entry.label}</span>
      {entry.active === true && <IconCheckOutlineRegular size={16} className={region === 'sidebar'
        ? "flex-none ml-auto absolute right-[9px] top-1/2 -translate-y-1/2 opacity-0 pointer-events-none [@media(hover:hover)]:opacity-100 [@media(hover:hover)]:group-hover:opacity-0 [@media(hover:hover)]:[html[data-input-modality='keyboard']_.group:focus-within_&]:opacity-0"
        : 'flex-none ml-auto'} />}
    </span>
    </DropdownMenuItem>
    {region === 'sidebar' && <span className="absolute right-1.5 top-0 bottom-0 flex items-center [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:[html[data-input-modality='keyboard']_.group:focus-within_&]:opacity-100">
      <UiTooltip delayMs={500}>
        <TooltipTrigger asChild>
          <DropdownMenuItem className="size-[22px] justify-center p-0"
            aria-label={t('pin', { name: entry.label })}
            onSelect={pin}>
            <IconPinOutlineRegular size={14} />
          </DropdownMenuItem>
        </TooltipTrigger>
        <TooltipContent side="bottom" portal align="end">{t('pinTooltip')}</TooltipContent>
      </UiTooltip>
    </span>}
  </div>
}

/**
 * Render unpinned sidebar entries or folded Conversation Views, followed by discovery and Creator actions.
 * @param props - Owner dismissal callback, injected actions, and localized copy.
 * @returns Menu rows for the region's More menu.
 */
export function EntryMenuContent({
  entries, onOpen, onPinnedChange, region, onDismiss, usePluginNavigation, browsePlugins, createPlugin, t, renderFactorySlot,
}: EntryMenuContentProps) {
  const moreEntries = region === 'sidebar' ? entries.filter(entry => !entry.pinned) : region === 'conversation' ? entries : []
  const browsable = usePluginNavigation(present => present)
  const install = useCallback((): void => { onDismiss(); browsePlugins() }, [browsePlugins, onDismiss])
  const create = useCallback((): void => { onDismiss(); createPlugin() }, [createPlugin, onDismiss])
  return <>
    {moreEntries.map(entry => <EntryMenuRow key={entry.id} entry={entry} region={region} onDismiss={onDismiss}
      onOpen={onOpen} onPinnedChange={onPinnedChange} t={t} renderFactorySlot={renderFactorySlot} />)}
    {region !== 'conversation' && <>
      {browsable && <div className="ling-menu-item-wrap relative">{moreEntries.length > 0 && <DropdownMenuSeparator className="ling-menu-separator [.ling-menu-item-wrap:first-child>&]:hidden [.ling-menu-separator+.ling-menu-item-wrap>&]:hidden" />}<DropdownMenuItem onSelect={install}>{<IconPluginPinwheelOutlineRegular size={16} />}
        {t('install')}
      </DropdownMenuItem></div>}
      <div className="ling-menu-item-wrap relative">{!browsable && moreEntries.length > 0 && <DropdownMenuSeparator className="ling-menu-separator [.ling-menu-item-wrap:first-child>&]:hidden [.ling-menu-separator+.ling-menu-item-wrap>&]:hidden" />}<DropdownMenuItem onSelect={create}>{<IconPlusOutlineRegular size={16} />}
        {t('create')}
      </DropdownMenuItem></div>
    </>}
  </>
}
