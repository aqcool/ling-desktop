/**
 * Sidebar shell: column geometry and global panel navigation.
 * Collapse is a slide plus crossfade:
 * content freezes at its expanded width (inline style) and fades out in place
 * while the sliding column (AppFrame grid tracks) clips it — nothing reflows
 * mid-slide. At settle the wide-only content unmounts and the upper
 * controls enter the 56px rail from the same horizontal offset (one icon each,
 * same top-down order) on one fade that ends with the slide. The bottom-pinned
 * settings control only fades. The workspace/session browsing region between
 * global panel rows and the foot is the `sidebar.workspaces` registrant's,
 * and the foot holds `sidebar.settings` plus `sidebar.footer.action`; the shell
 * hands them the wide flag (plus an expand request callback for the browser).
 * Through the browser's hookContext, the shell also hands it the scroller hook
 * that continues wheel scrolling over the sidebar viewport into its list.
 *
 */
import { Activity, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import clsx from 'clsx'
import { Sheet, SheetContent, SheetTitle, preservePanelFocus,
  MenuNavigation, DropdownMenu, TooltipContent, TooltipTrigger, UiTooltip, UiButton, IconAppsAddOutlineRegular,
  IconEditOutlineRegular, IconPanelLeftOutlineRegular, IconPinFillRegular, focusWithoutRing,
  isBehindModal, isDarwinDesktop, ShortcutKeys, useModalLayer, DropdownMenuContent, DropdownMenuTrigger } from '@deepseek-ai/dsh-client-ui-components/client'
import type { InjectFace, PropsRenderFactories, PropsRenderSlots, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {
  SidebarPanelActionsOwnerProps, SidebarPanelMetadata, SidebarRootComponentProps, SidebarRootInjected, SidebarSectionHookContext,
  SidebarSectionOwnerProps,
} from './contract/slots.ts'
import { FIXED_PANEL_ID } from './panel-pins.ts'
import { createScrollHandoff } from './scroll-handoff.ts'
import mark from './assets/ling-app-icon.png'
import css from './SidebarRoot.styles.ts'

/** Wide-content unmount delay; matches the 150ms wide-content fade-out. */
const COLLAPSE_SETTLE_MS = 150

const lingMark = <img className={css.lingMark} src={mark} alt="" draggable={false} />
const lingWordmark = (
  <svg data-ling-wordmark="" width="46" height="24" viewBox="0 0 108 56" fill="none"
    stroke="currentColor" strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 22C13 26 35 13 32 6C29 0 20 8 17 20C14 33 10 38 5 37C1 35 8 31 15 34C23 37 29 41 37 34" />
    <path d="M43 20C39 28 32 44 46 34L53 26M56 20L49 36C55 27 62 18 66 20C71 23 54 47 74 30" />
    <circle cx="47" cy="11" r="2.7" fill="currentColor" stroke="none" />
    <path d="M91 23C87 13 70 29 74 35C78 40 88 28 93 20L84 43C78 59 66 53 75 45C82 39 98 34 104 27" />
  </svg>
)

type PanelRowProps =
  Pick<SidebarPanelMetadata, 'id' | 'label'>
  & Pick<SidebarSectionOwnerProps, 'wide'>
  & Pick<PropsRuntime<'sidebar'>, 'usePanelInfo'>
  & Pick<InjectFace<SidebarRootInjected>, 'selectPanel' | 'trackEntryClick' | 'setPinned'>
  & { readonly unpinLabel: string; readonly unpinTooltip: string; readonly canUnpin: boolean }
  & PropsRenderFactories

/** Analytics category of an official panel; other panels are never reported. */
function officialEntry(id: string): 'plugin' | 'cron' | undefined {
  if (id === 'plugins') return 'plugin'
  return id === 'schedules' ? 'cron' : undefined
}

/** Each panel row subscribes only to its own selection state. */
function PanelRow({
  id, label, wide, unpinLabel, unpinTooltip, canUnpin, usePanelInfo, selectPanel, setPinned, trackEntryClick, renderFactorySlot,
}: PanelRowProps) {
  const active = usePanelInfo(info => info.activePanelId === id)
  const trailing = useId()
  const handleButtonClick = useCallback(() => {
    const entry = officialEntry(id)
    if (entry !== undefined) trackEntryClick({ menu_name: entry, position: 'sidebar' })
    selectPanel(id)
  }, [id, trackEntryClick, selectPanel])
  const buttonHandlers = {
    onClick: (event) => {
      // Unpin is rendered only while this navigation also renders More.
      const navigation = event.currentTarget.closest('nav') as HTMLElement
      const more = navigation.querySelector('button[aria-haspopup="menu"]') as HTMLButtonElement
      focusWithoutRing(more)
      setPinned(id, false)
    },
  } satisfies React.ComponentProps<typeof UiButton>
  return (
    <div className={clsx(css.panelEntry, wide && css.panelEntryWide, active && css.panelEntryActive)}>
      <UiTooltip delayMs={500} disabled={wide}>
        <TooltipTrigger asChild>
          <UiButton variant="ghost" size="sm"
            type="button"
            className={css.panelRow}
            aria-label={label}
            aria-describedby={trailing}
            aria-current={active ? 'page' : undefined}
            onClick={handleButtonClick}
          >
            <span className={css.panelGlyph} aria-hidden="true">
              {renderFactorySlot('sidebar.panel.icon', { id, size: wide ? 16 : 18, active })}
            </span>
            {wide && (
              <span className={clsx(css.panelTitle, css.wide)}>
                {label}
              </span>
            )}
            <span id={trailing} className={css.panelTrailing}>{renderFactorySlot('sidebar.panel.trailing', { id, wide, active })}</span>
          </UiButton>
        </TooltipTrigger>
        <TooltipContent portal={false}>{label}</TooltipContent>
      </UiTooltip>
      {wide && canUnpin && <UiTooltip delayMs={500}>
        <TooltipTrigger asChild>
          <UiButton variant="ghost" size="icon-sm" type="button" className={css.panelUnpin} aria-label={unpinLabel} {...buttonHandlers}>
            <IconPinFillRegular size={14} />
          </UiButton>
        </TooltipTrigger>
        <TooltipContent side="bottom" portal align="end">{unpinTooltip}</TooltipContent>
      </UiTooltip>}
    </div>
  )
}

type PanelMoreMenuProps =
  Pick<SidebarSectionOwnerProps, 'wide'>
  & Omit<SidebarPanelActionsOwnerProps, 'onDismiss'>
  & PropsRenderSlots<'sidebar.panellist.actions'>
  & Pick<InjectFace<SidebarRootInjected>, 'trackEntryClick'>
  & { readonly label: string }

/** The panel list's More launcher: a panel-row button whose menu rows come from `sidebar.panellist.actions`. */
function PanelMoreMenu({ wide, label, entries, onOpen, onPinnedChange, trackEntryClick, renderSlot }: PanelMoreMenuProps) {
  const [open, setOpen] = useState(false)
  const onDismiss = useCallback((): void => { setOpen(false) }, [])
  const handleButtonClick = useCallback(() => {
    trackEntryClick({ menu_name: 'more', position: 'sidebar' })
    setOpen(value => !value)
  }, [trackEntryClick, setOpen])
  return (
    <DropdownMenu open={open} modal={false}>
      <MenuNavigation open={open} onClose={onDismiss} portal autoFocus className={css.moreAnchor} listClassName={css.moreMenu}
        anchor={(
          <UiTooltip delayMs={500} disabled={wide}>
            <TooltipTrigger asChild>
              <UiButton variant="ghost" size="sm" type="button" className={css.panelRow} aria-label={label} aria-haspopup="menu" aria-expanded={open}
                onClick={handleButtonClick}>
                <span className={css.panelGlyph} aria-hidden="true"><IconAppsAddOutlineRegular size={wide ? 16 : 18} /></span>
                {wide && <span className={clsx(css.panelTitle, css.wide)}>{label}</span>}
              </UiButton>
            </TooltipTrigger>
            <TooltipContent portal={false}>{label}</TooltipContent>
          </UiTooltip>
        )} entries={<>
          {renderSlot('sidebar.panellist.actions', { entries, onOpen, onPinnedChange, onDismiss })}
        </>}>
        {({ anchor, anchorProps, triggerProps, content }) => (
          <span {...anchorProps}>
            {anchor}
            {triggerProps !== undefined && <DropdownMenuTrigger asChild><span {...triggerProps} /></DropdownMenuTrigger>}
            {content !== undefined && <DropdownMenuContent {...content} />}
          </span>
        )}
      </MenuNavigation>
    </DropdownMenu>
  )
}

/**
 * Render the sidebar column shell.
 * @param props - composed slot props (runtime share + injected callbacks, contract/slots.ts).
 * @returns the sidebar element tree.
 */
export function SidebarRoot({
  collapsed,
  width,
  drawer,
  animating,
  startSession,
  toggleSidebar,
  selectPanel,
  setPinned,
  trackEntryClick,
  useRemoteAccess,
  usePanels,
  useEntryPins,
  useEntryActions,
  useShortcuts,
  usePanelInfo,
  t,
  renderSlot,
  renderFactorySlot,
}: SidebarRootComponentProps) {
  const panels = usePanels(snapshot => snapshot)
  const unpinned = useEntryPins(ids => ids)
  const activePanelId = usePanelInfo(info => info.activePanelId)
  const hasEntryActions = useEntryActions(registered => registered)
  const shortcut = useShortcuts(rows => rows.find(row => row.id === 'sidebar.left.toggle'))
  const newShortcut = useShortcuts(rows => rows.find(row => row.id === 'session.new'))
  // A page whose access snapshot excludes starting a Session offers no New Session affordance.
  const canStartSession = useRemoteAccess('session/create')
  const toggleLabel = collapsed ? t('toggle.open') : t('toggle.collapse')
  // Wide content stays mounted while the collapse animates (fading via
  // .collapsed .wide), unmounts at settle, and remounts right away on expand.
  // A closed drawer retains its content with the rail phase already settled.
  const [settled, setSettled] = useState(collapsed)
  useEffect(() => {
    if (drawer || !collapsed) { setSettled(collapsed); return }
    const timer = window.setTimeout(() => { setSettled(true) }, COLLAPSE_SETTLE_MS)
    return () => { window.clearTimeout(timer) }
  }, [collapsed, drawer])
  const windowsTitlebar = document.documentElement.hasAttribute('data-windows-titlebar')
  useLayoutEffect(() => {
    if (!windowsTitlebar || !collapsed) return
    const root = document.documentElement
    root.classList.add('[--dsh-windows-menu-start:84px]')
    return () => { root.classList.remove('[--dsh-windows-menu-start:84px]') }
  }, [windowsTitlebar, collapsed])
  const wide = drawer || (windowsTitlebar ? !collapsed : !collapsed || !settled)
  const [scrollHandoff] = useState(createScrollHandoff)
  const sectionHookContext = useMemo<SidebarSectionHookContext>(
    () => ({ useSectionScroller: scrollHandoff.useSectionScroller }), [scrollHandoff],
  )
  // The Windows titlebar hosts the New Session controls while the sidebar is collapsed.
  const openNewSession = (): void => {
    trackEntryClick({ menu_name: 'new_session', position: windowsTitlebar && collapsed ? 'titlebar' : 'sidebar' })
    startSession()
  }
  // The Windows caption menus occupy the strip to the right of these controls
  // (that is what --dsh-windows-menu-start reserves), so a right-side bubble
  // lands under their text. Below the caption is the only clear side.
  const captionTooltipSide = windowsTitlebar ? 'bottom' : 'right'
  // Freeze the content at its expanded width while it fades out (collapsed
  // && wide): the sliding column then clips it instead of reflowing it. The
  // rail layout (.collapsed styles) only applies once the fade settles.
  const lastWideWidth = useRef(width)
  if (drawer || !collapsed) lastWideWidth.current = width

  // A closed drawer returns to the static rail; only a live collapse fades it in.
  const animateRail = useRef(!collapsed)
  if (drawer || !collapsed) animateRail.current = !collapsed

  const column = useRef<HTMLDivElement>(null)
  const sidebarFocus = useRef<Element | null>(null)
  const guardEscape = useModalLayer(column, drawer && !collapsed, toggleSidebar)
  useLayoutEffect(() => {
    if (!collapsed) return
    const controlled = sidebarFocus.current?.getAttribute('aria-controls')?.split(/\s+/) ?? []
    const ownsMenuFocus = controlled.some(id => document.getElementById(id)?.contains(document.activeElement))
    if (sidebarFocus.current !== document.activeElement && !ownsMenuFocus) return
    const opener = drawer
      ? column.current?.ownerDocument.querySelector<HTMLElement>('[data-sidebar-opener]')
      : column.current?.querySelector<HTMLElement>('[data-sidebar-toggle]')
    if (opener != null && !isBehindModal(opener)) focusWithoutRing(opener, { preventScroll: true })
  }, [drawer, collapsed])
  const [pointerInside, setPointerInside] = useState(false)
  const trackPointer = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const rect = event.currentTarget.getBoundingClientRect()
    setPointerInside(event.clientX >= rect.left && event.clientX < rect.right
      && event.clientY >= rect.top && event.clientY < rect.bottom)
  }

  const openPanel = useCallback((id: string): void => {
    const entry = officialEntry(id)
    if (entry !== undefined) trackEntryClick({ menu_name: entry, position: 'sidebar_more' })
    const panel = panels.find(candidate => candidate.id === id)
    if (panel !== undefined) selectPanel(panel.id)
  }, [panels, selectPanel, trackEntryClick])
  const darwinDesktop = isDarwinDesktop()
  // Rail resting state is the brand mark; hovering swaps in the panel icon
  // (the expand affordance, figma sidebar-hover flow). Expanded it is a plain
  // panel icon.
  const buttonHandlers = { onClick: () => { toggleSidebar() } }
  const toggle = (
    <UiTooltip delayMs={500}>
      <TooltipTrigger asChild>
        <UiButton variant="ghost" size="sm"
          data-sidebar-toggle
          data-modal-autofocus={drawer || undefined}
          type="button"
          className={clsx(css.iconButton, css.toggle)}
          aria-label={toggleLabel}
          aria-keyshortcuts={shortcut?.aria}
          {...buttonHandlers}
        >
          {!wide && !windowsTitlebar && (
            <span className={css.railMark} aria-hidden="true">
              {renderSlot('sidebar.brand.mark', { size: 24 }, { fallback: lingMark })}
            </span>
          )}
          {/* Rail icons render at 18 (figma rail spec); expanded keeps the glyph-native sizes. */}
          <IconPanelLeftOutlineRegular className={css.panelIcon} size={wide || windowsTitlebar ? 16 : 18} />
          {!wide && renderSlot('sidebar.toggle.badge', {})}
        </UiButton>
      </TooltipTrigger>
      <TooltipContent side={captionTooltipSide} portal={drawer} shortcutKeys={shortcut?.keys}>{toggleLabel}</TooltipContent>
    </UiTooltip>
  )

  const labelHandlers = { onClick: openNewSession }
  const sidebar = (
    <div
      ref={column}
      onFocusCapture={(event) => { sidebarFocus.current = event.target }}
      data-shortcut-modal={drawer ? 'sidebar' : undefined}
      aria-modal={drawer && !collapsed ? true : undefined}
      aria-label={drawer ? t('navigation.label') : undefined}
      tabIndex={drawer ? -1 : undefined}
      className={clsx(
        css.root, !wide && css.collapsed, !wide && animateRail.current && css.railIn,
        !drawer && collapsed && wide && css.fading, !pointerInside && css.quietBars,
      )}
      style={wide ? { width: !drawer && collapsed ? lastWideWidth.current : width } : undefined}
      data-sidebar-animating={animating || undefined}
      onPointerEnter={trackPointer}
      onPointerMove={trackPointer}
      onPointerLeave={() => { setPointerInside(false) }}
    >
      {drawer && <SheetTitle className="sr-only">{t('navigation.label')}</SheetTitle>}
      {/* macOS hiddenInset titlebar: the strip shares the row with the
          traffic lights and keeps the toggle at the sidebar's top-right. */}
      {darwinDesktop && <div className={css.topStrip} data-window-drag>{toggle}</div>}
      <div className={css.logoRow} data-window-drag>
        {/* Expanded, the brand doubles as a New Session shortcut while the
            access snapshot allows `session/create` — except on
            macOS, where it stays part of the logo row's window-drag surface
            (the drag-row controls rule would subtract a button);
            the collapsed rail's logo is the expand toggle below instead. */}
        {wide && (() => {
          const identity = (
            <span className={css.brandIdentity} aria-hidden="true">
              <span className={css.brandMark}>
                {renderSlot('sidebar.brand.mark', { size: 24 }, { fallback: lingMark })}
              </span>
              <span className={css.brandName}>
                {renderSlot('sidebar.brand.name', {}, { fallback: lingWordmark })}
              </span>
            </span>
          )
          const labelHandlers = { onClick: openNewSession }
          return darwinDesktop || !canStartSession
            ? <span className={clsx(css.brand, css.wide)}>{identity}</span>
            : (
              <UiButton variant="ghost" size="sm"
                type="button"
                className={clsx(css.brand, css.wide)}
                aria-label={t('session.new.label')}
                aria-keyshortcuts={newShortcut?.aria}
                {...labelHandlers}
              >
                {identity}
              </UiButton>
            )
        })()}
        {!darwinDesktop && toggle}
      </div>

      {/* The label fades before the hover/focus shortcut, including on translucent backgrounds. */}
      {canStartSession && (
        <div className={css.newSessionRow}>
          {renderSlot('sidebar.session.action', { wide }, {
            children: (
              <UiTooltip delayMs={500} disabled={wide}>
                <TooltipTrigger asChild>
                  <UiButton variant="ghost" size={wide ? 'sm' : 'icon'}
                    type="button"
                    className={css.newSession}
                    aria-label={t('session.new.label')}
                    aria-keyshortcuts={newShortcut?.aria}
                    {...labelHandlers}
                  >
                    <span className={css.newSessionLabelMask}><span className={css.newSessionContent}>
                      <IconEditOutlineRegular size={wide || windowsTitlebar ? 16 : 18} />
                      {wide && <span className={clsx(css.newSessionLabel, css.wide)}>{t('session.new')}</span>}
                    </span></span>
                    {wide && newShortcut !== undefined && newShortcut.keys.length > 0 && <span className={css.newSessionShortcut} aria-hidden="true">
                      <ShortcutKeys keys={newShortcut.keys} />
                    </span>}
                  </UiButton>
                </TooltipTrigger>
                <TooltipContent side={captionTooltipSide} portal={false} shortcutKeys={newShortcut?.keys}>{t('session.new.label')}</TooltipContent>
              </UiTooltip>
            ),
          })}
        </div>
      )}

      <div className={css.scrollRegion}>
        <div
          ref={scrollHandoff.bindViewportRef}
          className={css.scrollArea}
          data-sidebar-scrollport={wide ? '' : undefined}
        >
          {panels.length > 0 && (
            <nav className={css.panelList} aria-label={t('panels.label')}>
              {panels.filter(({ id }) => id === FIXED_PANEL_ID || !hasEntryActions || !unpinned.includes(id)).map(({ id, label }) => (
                <PanelRow
                  key={id}
                  id={id}
                  label={label}
                  wide={wide}
                  unpinLabel={t('panels.unpin', { name: label })}
                  unpinTooltip={t('panels.unpinTooltip')}
                  canUnpin={hasEntryActions && id !== FIXED_PANEL_ID}
                  setPinned={setPinned}
                  usePanelInfo={usePanelInfo}
                  selectPanel={selectPanel}
                  trackEntryClick={trackEntryClick}
                  renderFactorySlot={renderFactorySlot}
                />
              ))}
              {hasEntryActions && (
                <PanelMoreMenu
                  wide={wide}
                  label={t('panels.more')}
                  entries={panels.filter(({ id }) => id !== FIXED_PANEL_ID)
                    .map(({ id, label }) => ({ id, label, pinned: !unpinned.includes(id), active: id === activePanelId }))}
                  onOpen={openPanel}
                  onPinnedChange={setPinned}
                  trackEntryClick={trackEntryClick}
                  renderSlot={renderSlot}
                />
              )}
            </nav>
          )}
          <div className={css.regionArea}>
            {renderSlot('sidebar.workspaces', {
              wide,
              expandSidebar: () => { if (collapsed) toggleSidebar() },
            }, { hookContext: sectionHookContext })}
          </div>
        </div>
        <span className={css.scrollFade} aria-hidden="true" />
      </div>

      {/* Footer actions stack above Settings in both sidebar widths. */}
      <div className={css.footArea}>
        <div className={css.footerActions}>
          {renderSlot('sidebar.footer.action', { wide })}
        </div>
        <div className={css.settingsArea}>
          {renderSlot('sidebar.settings', { wide })}
        </div>
      </div>
    </div>
  )
  if (!drawer) return sidebar
  return (
    // Preserve the workspace tree, but disconnect the closed sheet's Escape listener after its slide.
    <Activity mode={collapsed && !animating ? 'hidden' : 'visible'}>
      <Sheet open={!collapsed} modal={false} onOpenChange={collapsed ? undefined : toggleSidebar}>
        <SheetContent forceMount inline asChild side="left" aria-describedby={undefined}
          onOpenAutoFocus={preservePanelFocus} onCloseAutoFocus={preservePanelFocus}
          onEscapeKeyDown={guardEscape} onInteractOutside={preservePanelFocus}>
          {sidebar}
        </SheetContent>
      </Sheet>
    </Activity>
  )
}
