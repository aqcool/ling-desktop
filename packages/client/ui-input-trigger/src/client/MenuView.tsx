/**
 * Trigger candidate menu: renders the InputTriggerService menu store into the
 * conversation.input.overlay anchor. Closed state renders null (the overlay
 * slot stays mounted); groups render in roster order under localized title
 * rows. A pending group keeps showing the items it already had (the reducer
 * retains them across a query refinement) and falls back to two skeleton
 * rows only while it has none; pointer picks route back through
 * the service (combobox pattern — focus never leaves the textarea, so rows
 * are mousedown-handled and the highlight is exposed via
 * aria-activedescendant on the listbox). A row reads title, then the
 * command-name alias when the title is not the name in another letter case
 * (a localized title), then the inline description. A source publishing crumbs gets a breadcrumb
 * header pinned above the scrolling list.
 */
import { Command, CommandList, CommandItem, CommandGroup, Kbd, UiButton, Popover, PopoverAnchor, PopoverContent, preservePanelFocus, pulseMotion } from '@deepseek-ai/dsh-client-ui-components/client'
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import clsx from 'clsx'
import { IconChevronRightOutlineRegular, ReferenceIconRegular, useAnchoredMaxHeight } from '@deepseek-ai/dsh-client-ui-components/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { MenuViewInjected } from './slots.ts'
import type { MenuKey } from './locales.ts'

const MENU_CLASS = 'z-[1100] flex max-h-[min(400px,var(--radix-popover-content-available-height))] w-(--radix-popover-trigger-width) flex-col overflow-hidden p-0'
const VIEWPORT_CLASS = 'min-h-0 max-h-none overflow-y-auto overscroll-contain [scrollbar-width:thin]'
const SECTION_TITLE_CLASS = 'px-2.5 pt-1.5 pb-1 text-[11px] leading-4 text-muted-foreground'
const ITEM_ICON_CLASS = 'inline-flex size-4 shrink-0 items-center justify-center [&_svg]:size-4 [&_svg]:text-inherit!'
const ITEM_NAME_CLASS = 'max-w-[45%] shrink-0 truncate text-sm text-foreground'
const ITEM_ALIAS_CLASS = 'max-w-[20%] shrink-0 truncate text-xs text-muted-foreground'
const ITEM_DESCRIPTION_CLASS = 'min-w-0 flex-1 truncate text-xs text-muted-foreground'
const TRAILING_CLASS = 'ml-auto inline-flex flex-none items-center gap-[3px]'
const DRILL_HINT_TEXT_CLASS = 'whitespace-nowrap text-xs leading-4 text-muted-foreground'
const DRILL_HINT_CLASS = 'px-1 font-[inherit] leading-4'
const SKELETON_ROW_CLASS = 'box-border flex min-h-[34px] items-center px-2 py-1.5'
const SKELETON_BAR_CLASS = 'h-[18px]  rounded-sm bg-muted'
const CRUMBS_CLASS = 'mb-0.5 flex flex-none flex-wrap items-center gap-0.5 border-b border-b-border px-[3px] pt-[3px] pb-[5px]'
const CRUMB_CLASS = 'max-w-[40%] flex-[0_1_auto] truncate px-[5px] py-0.5'
const CRUMB_CURRENT_CLASS = 'cursor-default bg-transparent text-foreground [@media(hover:hover)]:hover:cursor-default [@media(hover:hover)]:hover:bg-transparent [@media(hover:hover)]:hover:text-foreground'
const CRUMB_SEPARATOR_CLASS = 'inline-flex flex-none text-muted-foreground'

/** Full menu props: injected face + the locale seat. */
export type MenuViewProps = MenuViewInjected & PropsLocale<'slash.menu'>

/** Height cap that fits the two headings and eight built-in command rows. */
const MAX_HEIGHT = 400

/**
 * Viewport top margin: the conversation header's 76px block (title row plus
 * view tabs, ui-conversation) plus 8px of air, so a tall list stops below the
 * header instead of sliding under it.
 */
const TOP_MARGIN = 84

/** Stable command value across sources. CommandItem assigns its own DOM id. */
function optionId(source: string, index: number): string {
  return `dsh-slash-option-${source}-${index}`
}

/**
 * Render the candidate menu overlay entry.
 * @param props - injected face (the menu store and the pick route); `t` rides the standard locale seat.
 * @returns the dropdown while open; null while closed.
 */
export function MenuView({ menu, headers, onPick, onCrumb, onHover, onDismiss, t }: MenuViewProps) {
  const state = useSyncExternalStore(
    fn => menu.subscribe(fn),
    () => menu.getSnapshot(),
  )
  const crumbs = useSyncExternalStore(
    fn => headers.subscribe(fn),
    () => headers.getSnapshot(),
  )
  const anchorRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const [hasOverflowBelow, setHasOverflowBelow] = useState(false)
  // The list is bottom-anchored above the composer; clamp the design cap to
  // the space above it, re-measured on every store update (the anchor moves
  // when the composer grows).
  const maxHeight = useAnchoredMaxHeight(anchorRef, MAX_HEIGHT, state, TOP_MARGIN)
  const updateOverflowHint = useCallback(() => {
    const viewport = viewportRef.current
    setHasOverflowBelow(viewport !== null
      && viewport.scrollTop + viewport.clientHeight < viewport.scrollHeight - 1)
  }, [])
  useLayoutEffect(() => {
    updateOverflowHint()
  }, [state, maxHeight, updateOverflowHint])
  const highlight = state.open ? state.highlight : null
  // Focus stays in the textarea (combobox pattern), so the browser never
  // scrolls the active option into view on keyboard moves — do it here.
  const activeRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const option = activeRef.current
    if (option === null) viewportRef.current?.removeAttribute('aria-activedescendant')
    else {
      viewportRef.current?.setAttribute('aria-activedescendant', option.id)
      option.scrollIntoView({ block: 'nearest' })
    }
  }, [highlight])
  // Dismiss on pointer outside the menu AND outside the composer card
  // (clicking the textarea or bottom bar must not close the menu).
  useEffect(() => {
    if (!state.open) return
    const onPointerDown = (ev: PointerEvent): void => {
      const target = ev.target as Node
      if (listRef.current?.contains(target)) return
      const composerCard = anchorRef.current?.closest('[data-composer-card]')
      if (composerCard?.contains(target)) return
      onDismiss()
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => { document.removeEventListener('pointerdown', onPointerDown, true) }
  }, [state.open, onDismiss])
  if (!state.open) return null
  const mention = state.hit?.trigger === '@'
  const query = state.hit?.query.toLowerCase() ?? ''
  return (
    // The listbox role sits on the scrolling viewport, not this shell: a
    // breadcrumb header is not an option, and a listbox may not carry one.
    <Popover open>
      <PopoverAnchor ref={anchorRef} className="pointer-events-none absolute inset-x-0 top-0 h-0" />
      <PopoverContent side="top" align="start" sideOffset={8} collisionPadding={12}
        onOpenAutoFocus={preservePanelFocus} onCloseAutoFocus={preservePanelFocus}
        ref={listRef}
        className={MENU_CLASS}
        style={{ maxHeight }}
        data-trigger-menu=""
        data-overflow-below={hasOverflowBelow || undefined}
      >
        {mention && <div className={SECTION_TITLE_CLASS}>{t('context.add')}</div>}
        {state.groups.map((group) => {
          const trail = crumbs.get(group.source)
          return trail === undefined ? null : (
            <nav key={group.source} className={CRUMBS_CLASS} aria-label={t('crumbs.aria')}>
              {trail.map((crumb, index) => {
                const buttonHandlers = {
                  onMouseDown: (ev) => {
                    ev.preventDefault()
                    onCrumb(group.source, index)
                  },
                } satisfies React.ComponentProps<typeof UiButton>
                return (
                  <Fragment key={`${String(index)}-${crumb.value}`}>
                    {index > 0 && <span className={CRUMB_SEPARATOR_CLASS} aria-hidden><IconChevronRightOutlineRegular /></span>}
                    <UiButton variant="ghost" size="sm"
                      type="button"
                      className={clsx(CRUMB_CLASS, crumb.current === true && CRUMB_CURRENT_CLASS)}
                      aria-current={crumb.current === true ? 'location' : undefined}
                      disabled={crumb.current === true}
                      // mousedown, not click: the composer keeps focus, same as a row.
                      {...buttonHandlers}
                    >
                      {crumb.label}
                    </UiButton>
                  </Fragment>
                )
              })}
            </nav>
          )
        })}
        <Command shouldFilter={false} disablePointerSelection vimBindings={false} className="h-auto min-h-0 bg-transparent"
          label={t('suggestions.aria')} value={highlight === null ? '' : optionId(highlight.source, highlight.index)}>
          <CommandList ref={viewportRef} className={VIEWPORT_CLASS} label={t('suggestions.aria')}
            onScroll={updateOverflowHint}
          >
            {state.groups.map(group => (group.status === 'ready' && group.items.length === 0)
              ? null
              : (
                <CommandGroup className="p-0" key={group.source} value={group.source}>
                  {/* Source names key the dictionary open-endedly: the lookup chain
                      returns an unknown key verbatim, so an unregistered source
                      shows its raw name — hence the cast past the typed key union. */}
                  {group.showGroupTitle === false || group.items.some(item => item.section !== undefined)
                    ? null
                    : <div className={SECTION_TITLE_CLASS} role="presentation" data-source={group.source}>{t(group.source as MenuKey)}</div>}
                  {group.status === 'pending' && group.items.length === 0
                    ? (
                      <div role="status" aria-label={t('loading')} data-source={group.source}>
                        <div className={SKELETON_ROW_CLASS}><span ref={pulseMotion} className={`${SKELETON_BAR_CLASS} w-[32%]`} /></div>
                        <div className={SKELETON_ROW_CLASS}><span ref={pulseMotion} className={`${SKELETON_BAR_CLASS} w-[48%]`} /></div>
                      </div>
                    )
                    : group.items.map((item, index) => {
                      const active = highlight !== null && highlight.source === group.source && highlight.index === index
                      const label = item.label ?? item.name
                      const match = query ? label.toLowerCase().indexOf(query) : -1
                      const buttonHandlers = {
                        onMouseDown: (ev) => {
                          ev.preventDefault()
                          onPick(group.source, index)
                        },
                        onMouseMove: active ? undefined : () => { onHover(group.source, index) },
                      } satisfies React.ComponentProps<typeof CommandItem>
                      const ariaHandlers = {
                        onMouseDown: (ev) => {
                          ev.preventDefault()
                          ev.stopPropagation()
                          onPick(group.source, index, 'drill')
                        },
                      } satisfies React.ComponentProps<typeof UiButton>
                      return (
                        <Fragment key={optionId(group.source, index)}>
                          {item.section !== undefined && item.section !== group.items[index - 1]?.section
                            ? <div className={SECTION_TITLE_CLASS} role="presentation">{item.section}</div>
                            : null}
                          <div className="flex items-center gap-1">
                            <CommandItem ref={active ? activeRef : undefined} value={optionId(group.source, index)} className="min-w-0 flex-1 cursor-pointer"
                              // mousedown, not click: the textarea keeps focus (combobox
                              // pattern) — preventing default stops the focus steal, and the
                              // pick runs before any blur-driven teardown.
                              {...buttonHandlers}
                            // mousemove, not mouseenter: real pointer motion moves the
                            // shared highlight; keyboard scrolling rows under a resting
                            // pointer must not steal it back.
                            >
                              {item.icon !== undefined && (
                                <span className={clsx(ITEM_ICON_CLASS, active
                                  ? 'text-accent-foreground'
                                  : 'text-muted-foreground')} aria-hidden>
                                  {typeof item.icon === 'string'
                                    ? <ReferenceIconRegular kind={item.icon} size={16} />
                                    : <item.icon size={16} />}
                                </span>
                              )}
                              <span className={ITEM_NAME_CLASS}>
                                {match < 0 ? label : <>{label.slice(0, match)}<strong className="font-semibold">{label.slice(match, match + query.length)}</strong>{label.slice(match + query.length)}</>}
                              </span>
                              {item.label !== undefined && item.label.toLowerCase() !== item.name.toLowerCase() && (
                                <span className={ITEM_ALIAS_CLASS}>{item.name}</span>
                              )}
                              {item.description !== undefined && <span className={ITEM_DESCRIPTION_CLASS}>{item.description}</span>}
                            </CommandItem>
                            {item.drill === true && (
                              <span className={TRAILING_CLASS}>
                                {/* Visual hint only: Tab drills the highlighted row (the
                                    keyboard twin of the chevron, which owns the aria label). */}
                                <span className={clsx(DRILL_HINT_TEXT_CLASS, active ? 'inline-flex' : 'hidden')} aria-hidden>{t('drill.hint')}</span>
                                <Kbd className={clsx(DRILL_HINT_CLASS, active ? 'inline-flex' : 'hidden')} aria-hidden>{t('drill.key')}</Kbd>
                                <UiButton variant="ghost" size="icon-xs" type="button" tabIndex={-1}
                                  aria-label={t('drill.aria')}
                                  // mousedown so the composer keeps focus, same as the row;
                                  // stopPropagation keeps the row's settling pick out of it.
                                  {...ariaHandlers}
                                >
                                  <IconChevronRightOutlineRegular size={12} />
                                </UiButton>
                              </span>
                            )}
                          </div>
                        </Fragment>
                      )
                    })}
                </CommandGroup>
              ))}
          </CommandList>
        </Command>
        <div aria-hidden className="mt-1 hidden shrink-0 items-center gap-3 border-t px-2.5 pt-1.5 pb-1 text-[11px] text-muted-foreground sm:flex">
          <span className="flex items-center gap-1"><Kbd>↑</Kbd><Kbd>↓</Kbd>{t('keys.move')}</span>
          <span className="flex items-center gap-1"><Kbd>↵</Kbd>{t('keys.select')}</span>
          <span className="flex items-center gap-1"><Kbd>esc</Kbd>{t('keys.close')}</span>
        </div>
      </PopoverContent>
    </Popover>
  )
}
