/** Tailwind utilities for SidebarRoot. */
const styles = {
  root: `ling-sidebar-root-root flex flex-col h-full
    [padding:6px_var(--dsh-sidebar-inline-padding)] box-border text-foreground text-[length:var(--ui-font-size,var(--text-base))]
    
    
    data-[sidebar-animating]:[transition:width_300ms_var(--ease-in-out)]
    motion-reduce:data-[sidebar-animating]:transition-none motion-reduce:data-[sidebar-animating]:animate-none`,
  collapsed: `ling-sidebar-root-collapsed [.ling-sidebar-root-root&]:px-2.5 [.ling-sidebar-root-root&]:pt-4.5
    [.ling-sidebar-root-root&]:pb-1.5 [[data-windows-titlebar]_.ling-sidebar-root-root&]:p-0`,
  logoRow: `[[data-windows-titlebar]_.ling-sidebar-root-root_&]:h-10
    [[data-windows-titlebar]_.ling-sidebar-root-root_&]:m-0 [[data-windows-titlebar]_.ling-sidebar-root-root_&]:p-0
    [[data-windows-titlebar]_.ling-sidebar-root-root.ling-sidebar-root-collapsed_&]:h-0
    [.ling-sidebar-root-top-strip+&]:[margin-top:-12px] flex-none flex items-center justify-end gap-2 h-15 pl-2
    pr-0 py-2 mb-0 box-border overflow-hidden [.ling-sidebar-root-collapsed_&]:h-9
    [.ling-sidebar-root-collapsed_&]:p-0 [.ling-sidebar-root-collapsed_&]:mb-3
    [.ling-sidebar-root-collapsed_&]:justify-start [.ling-sidebar-root-collapsed_&]:overflow-visible`,
  toggle: `ling-sidebar-root-toggle [[data-windows-titlebar]_&]:fixed
    [[data-windows-titlebar]_&]:[top:calc((var(--dsh-windows-titlebar-height)_-_28px)_/_2)]
    [[data-windows-titlebar]_&]:left-3 [[data-windows-titlebar]_&]:z-30
    [[data-windows-titlebar]_&]:[-webkit-app-region:no-drag]
    [[data-windows-titlebar]_.ling-sidebar-root-collapsed_&]:w-7
    [[data-windows-titlebar]_.ling-sidebar-root-collapsed_&]:h-7
    [[data-windows-titlebar]_.ling-sidebar-root-collapsed_&]:rounded-sm
    [[data-windows-titlebar]_.ling-sidebar-root-collapsed_&]:text-muted-foreground
    [html[data-platform='darwin']:not([data-fullscreen])_.ling-sidebar-root-root:not(.ling-sidebar-root-collapsed)>.ling-sidebar-root-top-strip>&]:[transform:translateX(4px)]
    [.ling-sidebar-root-icon-button&:focus-visible]:[outline:3px_solid_var(--ring,var(--primary))]
    [.ling-sidebar-root-icon-button&:focus-visible]:[outline-offset:-2px]`,
  brand: `[[data-windows-titlebar]_.ling-sidebar-root-root:not(.ling-sidebar-root-collapsed)_&]:pl-2 flex-1 min-w-0
    inline-flex items-center overflow-hidden p-0 [[data-platform='darwin']_&]:cursor-default`,
  brandIdentity: '[[data-windows-titlebar]_&]:[transform:translateY(1px)] inline-flex items-center gap-[5px] h-6 min-w-0',
  brandMark: '[[data-windows-titlebar]_&]:[transform:translateX(1px)] flex-none inline-flex items-center justify-center',
  brandName: `[[data-windows-titlebar]_&]:font-normal inline-flex items-center gap-1.5 min-w-0 h-6 text-lg font-semibold
    leading-6 [letter-spacing:0.04em]`,
  newSessionRow: `ling-sidebar-root-new-session-row [[data-windows-titlebar]_.ling-sidebar-root-root:not(.ling-sidebar-root-collapsed)_&]:mt-1.5
    [.ling-sidebar-root-rail-in_&>[data-slot='sidebar.session.action']>*]:animate-in
    [.ling-sidebar-root-rail-in_&_[data-slot-children='sidebar.session.action']:where(:scope,*):not(:where([data-slot='sidebar.session.action']_:not([data-slot-children='sidebar.session.action'])_*))>*]:animate-in
    [.ling-sidebar-root-rail-in_&_[data-slot-children='sidebar.session.action']:where(:scope,*)]:animate-none
    flex-none flex items-center gap-1.5 [margin:0_var(--dsh-sidebar-paint-inset)]
    [.ling-sidebar-root-collapsed_&]:flex-col [.ling-sidebar-root-collapsed_&]:items-start
    [.ling-sidebar-root-collapsed_&]:gap-1 [.ling-sidebar-root-collapsed_&]:mx-0
    [.ling-sidebar-root-collapsed_&]:mt-0 [.ling-sidebar-root-collapsed_&]:mb-3
    motion-reduce:[.ling-sidebar-root-rail-in_&>[data-slot='sidebar.session.action']>*]:transition-none
    motion-reduce:[.ling-sidebar-root-rail-in_&>[data-slot='sidebar.session.action']>*]:animate-none
    motion-reduce:[.ling-sidebar-root-rail-in_&_[data-slot-children='sidebar.session.action']:where(:scope,*):not(:where([data-slot='sidebar.session.action']_:not([data-slot-children='sidebar.session.action'])_*))>*]:transition-none
    motion-reduce:[.ling-sidebar-root-rail-in_&_[data-slot-children='sidebar.session.action']:where(:scope,*):not(:where([data-slot='sidebar.session.action']_:not([data-slot-children='sidebar.session.action'])_*))>*]:animate-none`,
  panelList: `[[data-windows-titlebar]_.ling-sidebar-root-collapsed_&]:hidden
    [.ling-sidebar-root-rail-in_&]:animate-in [grid-column:2]
    [grid-row:2] flex-none flex flex-col gap-0.5 mb-2 [.ling-sidebar-root-collapsed_&]:gap-3
    [.ling-sidebar-root-collapsed_&]:mb-3 motion-reduce:[.ling-sidebar-root-rail-in_&]:transition-none
    motion-reduce:[.ling-sidebar-root-rail-in_&]:animate-none`,
  regionArea: `[[data-windows-titlebar]_.ling-sidebar-root-collapsed_&]:hidden
    [.ling-sidebar-root-rail-in_&]:animate-in [grid-column:2]
    [grid-row:4] min-h-0 min-w-0 flex flex-col [.ling-sidebar-root-collapsed_&]:flex-1
    motion-reduce:[.ling-sidebar-root-rail-in_&]:transition-none
    motion-reduce:[.ling-sidebar-root-rail-in_&]:animate-none`,
  footArea: `[[data-windows-titlebar]_.ling-sidebar-root-collapsed_&]:hidden
    [.ling-sidebar-root-rail-in_&]:animate-in flex-none
    flex flex-col [.ling-sidebar-root-collapsed_&]:items-center
    motion-reduce:[.ling-sidebar-root-rail-in_&]:transition-none
    motion-reduce:[.ling-sidebar-root-rail-in_&]:animate-none`,
  newSession: `ling-sidebar-root-new-session [[data-windows-titlebar]_.ling-sidebar-root-collapsed_&]:fixed
    [[data-windows-titlebar]_.ling-sidebar-root-collapsed_&]:[top:calc((var(--dsh-windows-titlebar-height)_-_28px)_/_2)]
    [[data-windows-titlebar]_.ling-sidebar-root-collapsed_&]:left-12
    [[data-windows-titlebar]_.ling-sidebar-root-collapsed_&]:m-0
    [[data-windows-titlebar]_.ling-sidebar-root-collapsed_&]:p-0
    [[data-windows-titlebar]_.ling-sidebar-root-collapsed_&]:border-none
    [[data-windows-titlebar]_.ling-sidebar-root-collapsed_&]:z-30
    [[data-windows-titlebar]_.ling-sidebar-root-collapsed_&]:[-webkit-app-region:no-drag]
    [[data-windows-titlebar]_.ling-sidebar-root-rail-in_&]:animate-none
    [[data-windows-titlebar]_.ling-sidebar-root-collapsed_&]:w-7
    [[data-windows-titlebar]_.ling-sidebar-root-collapsed_&]:h-7
    [[data-windows-titlebar]_.ling-sidebar-root-collapsed_&]:rounded-sm
    [[data-windows-titlebar]_.ling-sidebar-root-collapsed_&]:text-muted-foreground [container-type:inline-size]
    relative flex-auto min-w-0 flex items-center justify-start gap-0 h-8 px-3 py-[5px] m-0 box-border
    text-[length:var(--ui-font-size,var(--text-base))] font-normal leading-5 text-left overflow-hidden
    [[data-platform='darwin']_:where(.ling-sidebar-root-root:not([role='dialog']))_&]:[transition:background-color_150ms_var(--ease-in-out)]
    [.ling-sidebar-root-collapsed_:where(:scope,*)_&]:flex-none
    [.ling-sidebar-root-collapsed_:where(:scope,*)_&]:w-9 [.ling-sidebar-root-collapsed_:where(:scope,*)_&]:h-9
    [.ling-sidebar-root-collapsed_:where(:scope,*)_&]:p-0 [.ling-sidebar-root-collapsed_:where(:scope,*)_&]:m-0
    [.ling-sidebar-root-collapsed_:where(:scope,*)_&]:gap-0
    [.ling-sidebar-root-collapsed_:where(:scope,*)_&]:[border-color:transparent]
    [[data-platform='darwin']:not([data-fullscreen])_:where(.ling-sidebar-root-root:not([role='dialog'])).ling-sidebar-root-collapsed_&]:[background:var(--sidebar)]
    [@media(hover:hover)]:[[data-platform='darwin']:not([data-fullscreen])_:where(.ling-sidebar-root-root:not([role='dialog'])).ling-sidebar-root-collapsed_&:hover]:[background:var(--sidebar-accent)]
    motion-reduce:[[data-platform='darwin']_:where(.ling-sidebar-root-root:not([role='dialog']))_&]:transition-none
    motion-reduce:[[data-platform='darwin']_:where(.ling-sidebar-root-root:not([role='dialog']))_&]:animate-none`,
  iconButton: `ling-sidebar-root-icon-button [[data-windows-titlebar]_.ling-sidebar-root-rail-in_&]:animate-none
    [.ling-sidebar-root-rail-in_&]:animate-in relative
    flex-none inline-flex items-center justify-center w-7 h-7 p-0 [.ling-sidebar-root-collapsed_&]:w-9
    [.ling-sidebar-root-collapsed_&]:h-9 motion-reduce:[.ling-sidebar-root-rail-in_&]:transition-none
    motion-reduce:[.ling-sidebar-root-rail-in_&]:animate-none`,
  panelIcon: `[[data-windows-titlebar]_.ling-sidebar-root-collapsed_.ling-sidebar-root-toggle_&]:inline
    [.ling-sidebar-root-collapsed_.ling-sidebar-root-toggle_&]:hidden
    [@media(hover:hover)]:[.ling-sidebar-root-collapsed_.ling-sidebar-root-toggle:hover_&]:inline`,
  quietBars: `[.ling-sidebar-root-root&]:[--dsh-scrollbar-thumb:transparent]
    [.ling-sidebar-root-root&]:[--dsh-scrollbar-thumb-hover:transparent]
    [.ling-sidebar-root-root&]:[transition:--dsh-scrollbar-thumb_200ms_linear_500ms,--dsh-scrollbar-thumb-hover_200ms_linear_500ms]
    motion-reduce:[.ling-sidebar-root-root&]:[transition-duration:0s]`,
  fading: `[&>*]:opacity-0 [&>*]:[transition:opacity_150ms_var(--ease-in-out)] motion-reduce:[&>*]:transition-none
    motion-reduce:[&>*]:animate-none`,
  wide: 'animate-in motion-reduce:transition-none motion-reduce:animate-none',
  topStrip: `ling-sidebar-root-top-strip flex-none flex items-center justify-end h-13 box-border
    [margin:-6px_calc(-1_*_var(--dsh-sidebar-inline-padding))_0] px-3 pt-0 pb-0.5
    [[data-fullscreen]_&]:justify-start`,
  lingMark: 'block w-6 h-6',
  railMark: `[@media(hover:hover)]:[.ling-sidebar-root-collapsed_.ling-sidebar-root-toggle:hover_&]:hidden inline-flex
    items-center justify-center`,
  newSessionLabel: 'max-w-[200px] overflow-hidden whitespace-nowrap [.ling-sidebar-root-collapsed_:where(:scope,*)_&]:max-w-0',
  newSessionLabelMask: `flex-1 min-w-0
    [.ling-sidebar-root-new-session:focus-visible_&:has(+.ling-sidebar-root-new-session-shortcut)]:overflow-hidden
    [.ling-sidebar-root-new-session:focus-visible_&:has(+.ling-sidebar-root-new-session-shortcut)]:[mask-image:linear-gradient(to_right,black_calc(100%_-_16px),transparent)]
    [@media(hover:hover)]:[.ling-sidebar-root-new-session:hover_&:has(+.ling-sidebar-root-new-session-shortcut)]:overflow-hidden
    [@media(hover:hover)]:[.ling-sidebar-root-new-session:hover_&:has(+.ling-sidebar-root-new-session-shortcut)]:[mask-image:linear-gradient(to_right,black_calc(100%_-_16px),transparent)]`,
  newSessionContent: 'flex w-[100cqw] items-center justify-start [gap:var(--dsh-sidebar-label-gap)] [&>svg]:flex-none [.ling-sidebar-root-collapsed_&]:justify-center',
  newSessionShortcut: `ling-sidebar-root-new-session-shortcut opacity-0 inline-flex flex-none pointer-events-none font-normal
    [.ling-sidebar-root-new-session:focus-visible_&]:opacity-100
    [@media(hover:hover)]:[.ling-sidebar-root-new-session:hover_&]:opacity-100`,
  scrollRegion: `mt-1 relative flex-1 min-h-0 flex flex-col [.ling-sidebar-root-new-session-row+&]:mt-0
    [.ling-sidebar-root-root:not(.ling-sidebar-root-collapsed)_&]:[container-type:size]
    [.ling-sidebar-root-collapsed_&]:mt-0`,
  scrollArea: `flex-1 min-h-0 grid [grid-template-columns:4px_minmax(0,1fr)_calc(var(--dsh-sidebar-inline-padding)_-_2px)]
    [grid-template-rows:8px_max-content_2px_max-content] [.ling-sidebar-root-new-session-row+div_&]:[grid-template-rows:2px_max-content_2px_max-content] [align-content:start] [margin-left:-4px]
    [margin-right:calc(2px_-_var(--dsh-sidebar-inline-padding))] overflow-x-hidden overflow-y-auto
    [.ling-sidebar-root-root:not(.ling-sidebar-root-collapsed)_&]:[container-type:scroll-state]
    [.ling-sidebar-root-root:not(.ling-sidebar-root-collapsed)_&]:[scrollbar-width:none]
    [.ling-sidebar-root-root:not(.ling-sidebar-root-collapsed)_&::-webkit-scrollbar]:hidden
    [&::before]:content-[''] [&::before]:[grid-column:2] [&::before]:pointer-events-none [&::after]:content-['']
    [&::after]:[grid-column:2] [&::after]:pointer-events-none [&::before]:[grid-row:1] [&::after]:[grid-row:3]
    [.ling-sidebar-root-collapsed_&::before]:hidden [.ling-sidebar-root-collapsed_&::after]:hidden
    [.ling-sidebar-root-collapsed_&]:flex [.ling-sidebar-root-collapsed_&]:flex-col
    [.ling-sidebar-root-collapsed_&]:m-0 [.ling-sidebar-root-collapsed_&]:p-0
    [.ling-sidebar-root-collapsed_&]:overflow-visible`,
  scrollFade: `absolute [inset-inline:0] bottom-0 h-6
    [background:linear-gradient(to_bottom,transparent,var(--sidebar))] pointer-events-none
    [[data-platform='darwin']_&]:opacity-100
    [[data-platform='darwin']_&]:[transition:opacity_150ms_var(--ease-in-out)]
    [[data-platform='darwin']:not([data-fullscreen])_&]:opacity-0 [.ling-sidebar-root-collapsed_&]:hidden
    motion-reduce:[[data-platform='darwin']_&]:transition-none
    motion-reduce:[[data-platform='darwin']_&]:animate-none`,
  panelEntry: `ling-sidebar-root-panel-entry relative flex [border-inline:var(--dsh-sidebar-paint-inset)_solid_transparent]
    rounded-md [background-clip:padding-box]
    [&:has(:focus-visible)]:bg-accent
    hover:bg-accent [.ling-sidebar-root-collapsed_&]:[border-inline:0]`,
  panelEntryWide: 'ling-sidebar-root-panel-entry-wide [&>*:first-child]:flex-1 [&>*:first-child]:min-w-0',
  panelRow: `[.ling-sidebar-root-panel-entry-wide_&]:w-full [.ling-sidebar-root-panel-entry-wide_&]:m-0
    [.ling-sidebar-root-panel-entry-wide_&]:[border-inline:0] [.ling-sidebar-root-panel-entry-wide_&]:pr-9.5
    [@media(hover:hover)]:[.ling-sidebar-root-panel-entry-wide_&]:pr-[7px] flex items-center justify-start font-normal
    [gap:var(--dsh-sidebar-label-gap)] m-0 min-h-8
    [padding:5px_calc(var(--dsh-sidebar-row-padding)_-_var(--dsh-sidebar-paint-inset))] box-border
    [border-inline:var(--dsh-sidebar-paint-inset)_solid_transparent] [background-clip:padding-box] text-left
    focus-visible:[outline-offset:-2px]
    [&[aria-expanded='true']]:bg-accent
    [.ling-sidebar-root-collapsed_&]:w-9 [.ling-sidebar-root-collapsed_&]:h-9
    [.ling-sidebar-root-collapsed_&]:justify-center [.ling-sidebar-root-collapsed_&]:m-0
    [.ling-sidebar-root-collapsed_&]:[border-inline:0]
    [.ling-sidebar-root-collapsed_&]:[background-clip:border-box] [.ling-sidebar-root-collapsed_&]:p-0`,
  panelEntryActive: 'bg-accent',
  panelUnpin: `ling-sidebar-root-panel-unpin absolute right-0 top-0.5 inline-flex items-center justify-center w-7 h-7 p-0
    text-muted-foreground focus-visible:[outline-offset:-2px]
    [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:[.ling-sidebar-root-panel-entry:hover_&]:opacity-100
    [@media(hover:hover)]:[.ling-sidebar-root-panel-entry:has(:focus-visible)_&]:opacity-100`,
  panelTrailing: `flex-none inline-flex items-center ml-auto text-muted-foreground
    text-xs leading-4.5 tabular-nums
    [.ling-sidebar-root-collapsed_&]:absolute [.ling-sidebar-root-collapsed_&]:right-[5px]
    [.ling-sidebar-root-collapsed_&]:top-[5px]
    [@media(hover:hover)]:[.ling-sidebar-root-panel-entry-wide_&]:justify-end
    [@media(hover:hover)]:[.ling-sidebar-root-panel-entry-wide_&]:min-w-[31px]
    [@media(hover:hover)]:[.ling-sidebar-root-panel-entry:has(.ling-sidebar-root-panel-unpin):hover_&]:opacity-0
    [@media(hover:hover)]:[.ling-sidebar-root-panel-entry:has(.ling-sidebar-root-panel-unpin):has(:focus-visible)_&]:opacity-0`,
  moreAnchor: 'flex flex-col',
  moreMenu: 'w-[288px] [max-width:calc(100vw_-_24px)]',
  panelGlyph: 'flex-none inline-flex items-center justify-center',
  panelTitle: 'min-w-0 overflow-hidden text-ellipsis whitespace-nowrap',
  settingsArea: `flex-none min-w-0 w-full [.ling-sidebar-root-collapsed_&]:flex [.ling-sidebar-root-collapsed_&]:justify-center
    [.ling-sidebar-root-collapsed_&]:w-auto`,
  footerActions: `flex-none min-w-0 w-full flex [.ling-sidebar-root-collapsed_&]:flex
    [.ling-sidebar-root-collapsed_&]:justify-center [.ling-sidebar-root-collapsed_&]:w-auto`,
  railIn: 'ling-sidebar-root-rail-in',
}

export default styles
