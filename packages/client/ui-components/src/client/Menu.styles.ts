/** Tailwind utilities for Menu. */
const styles = {
  root: 'relative inline-flex',
  list: `ling-menu-list box-border flex flex-col overflow-hidden [--dsh-menu-row-height:32px] z-100 [min-width:min(144px,calc(100vw_-_24px))]
    [max-width:min(360px,calc(100vw_-_24px))]
    [&[data-context-menu]:not([data-menu-popup]):not(:has([role='menuitem']))]:hidden
    [&:has(>.ling-menu-search)]:[min-width:min(216px,calc(100vw_-_24px))]
    data-[menu-phase=dismiss]:pointer-events-none data-[menu-phase=replace]:pointer-events-none
    [&[data-menu-phase='enter']>*]:animate-in [&[data-menu-phase='enter']>*]:fade-in [&[data-menu-phase='enter']>*]:duration-(--dsh-menu-enter)
    [&[data-menu-phase='dismiss']>*]:animate-out [&[data-menu-phase='dismiss']>*]:fade-out [&[data-menu-phase='dismiss']>*]:duration-(--dsh-menu-dismiss) [&[data-menu-phase='dismiss']>*]:fill-mode-both
    [&[data-menu-phase='replace']>*]:animate-out [&[data-menu-phase='replace']>*]:fade-out [&[data-menu-phase='replace']>*]:fill-mode-both
    [&[data-menu-phase='replace']>*]:[animation-duration:var(--dsh-menu-replace)]
    motion-reduce:[&[data-menu-phase]>*]:[animation-duration:0ms]`,
  submenu: `ling-menu-submenu box-border flex flex-col overflow-hidden [--dsh-menu-row-height:32px]
    z-1101 w-max [min-width:min(163px,calc(100vw_-_24px))] [max-width:min(360px,calc(100vw_-_24px))]`,
  scrollable: `ling-menu-scrollable [max-height:calc(100vh_-_12px_-_max(12px,var(--dsh-frame-overlay-top,12px)))]
    [max-height:calc(100dvh_-_12px_-_max(12px,var(--dsh-frame-overlay-top,12px)))]
    [.ling-menu-list[data-context-menu]&]:[max-height:calc(100vh_-_24px)]
    [.ling-menu-list[data-context-menu]&]:[max-height:calc(100dvh_-_24px)]`,
  viewport: `ling-menu-viewport flex flex-col min-h-0
    [max-height:calc(var(--dsh-menu-visible-rows)_*_var(--dsh-menu-row-height))]
    [.ling-menu-scrollable_&]:overflow-y-auto [&_[data-slot-item]]:[--menu-item-leading-separator:none]
    [&_[data-slot-item]:nth-child(n+2_of_[data-slot-item]:has(>:is(.ling-menu-item-wrap,[role='menuitem']):not([hidden]),>:not([hidden],[role='menu'])>:is(.ling-menu-item-wrap,[role='menuitem']):not([hidden])))]:[--menu-item-leading-separator:block]`,
  footer: `flex-none flex flex-col mt-[3px] pt-[3px] border-t
    [.ling-menu-list[data-context-menu]_&:has(>.ling-menu-separator:first-child)]:mt-0
    [.ling-menu-list[data-context-menu]_&:has(>.ling-menu-separator:first-child)]:pt-0
    [.ling-menu-list[data-context-menu]_&:has(>.ling-menu-separator:first-child)]:[border-top:none]`,
  searchRows: 'flex flex-col min-h-0',
  search: 'ling-menu-search [--dsh-search-field-height:var(--dsh-menu-row-height)]',
  searchStatus: `box-border [min-block-size:var(--dsh-menu-row-height)] flex items-center px-2 py-1.5 text-sm
    text-muted-foreground`,
  itemWrap: 'ling-menu-item-wrap relative',
  item: `w-full min-h-(--dsh-menu-row-height) text-left disabled:opacity-50 aria-disabled:opacity-50
    [@media(hover:hover)]:[&:hover:not(:disabled):not([aria-disabled='true'])]:bg-accent`,
  denseList: 'ling-menu-dense-list',
  label: '',
  compactList: `ling-menu-compact-list
    [.ling-menu-list&]:[min-width:min(156px,calc(100vw_-_24px))] [.ling-menu-list&]:p-1
    [.ling-menu-submenu&]:[min-width:min(156px,calc(100vw_-_24px))] [.ling-menu-submenu&]:p-1`,
  itemIcon: 'inline-flex size-4 shrink-0 items-center justify-center',
  separator: `ling-menu-separator [.ling-menu-separator+&]:hidden
    [.ling-menu-separator+.ling-menu-item-wrap>&:first-child]:hidden
    [.ling-menu-item-wrap:first-child>&:first-child]:hidden
    [[data-slot-item]>.ling-menu-item-wrap:first-child>&:first-child]:[display:var(--menu-item-leading-separator,none)]
    [.ling-menu-viewport>.ling-menu-item-wrap+[data-slot]_.ling-menu-item-wrap:first-child>&:first-child]:block`,
  check: 'w-3.5 h-3.5 flex-none text-foreground',
  itemLabel: 'flex-1 min-w-0 overflow-hidden text-ellipsis whitespace-nowrap',
  shortcut: `ling-menu-shortcut flex-none ms-auto
    [@media(pointer:coarse)]:[html:not([data-input-modality='keyboard'])_&]:hidden`,
  submenuAnchor: 'absolute inset-0 pointer-events-none',
  parentPage: 'invisible pointer-events-none',
}

export default styles
