/** Tailwind utilities for SidebarRight. */
const styles = {
  session: 'contents [&[hidden]]:hidden',
  panel: `[width:var(--dsh-sidebar-right-panel-width)] [--dsh-dockkit-dock-layer:10] [--dsh-dockkit-float-layer:60]
    absolute top-0 right-0 bottom-0 flex flex-col min-w-0 overflow-clip pointer-events-none
    [&:not([data-sidebar-right-open])]:[--dsh-sidebar-width:var(--dsh-sidebar-right-panel-width)]
    motion-safe:data-[sidebar-right-opening]:[--dsh-sidebar-width:var(--dsh-sidebar-right-panel-width)]
    [&_[data-dockkit-host='dock']]:[transform:translateX(var(--dsh-sidebar-width))]
    [&_[data-dockkit-host='dock']]:invisible
    [&_[data-dockkit-host='dock']]:[transition:transform_300ms_var(--ease-in-out),visibility_0s_linear_300ms]
    [&_[data-dockkit-empty]]:[transform:translateX(var(--dsh-sidebar-width))] [&_[data-dockkit-empty]]:invisible
    [&_[data-dockkit-empty]]:[transition:transform_300ms_var(--ease-in-out),visibility_0s_linear_300ms]
    [&_[data-dockkit-divider]]:[transform:translateX(var(--dsh-sidebar-width))]
    [&_[data-dockkit-divider]]:invisible
    [&_[data-dockkit-divider]]:[transition:transform_300ms_var(--ease-in-out),visibility_0s_linear_300ms]
    [&[data-sidebar-right-open]_[data-dockkit-host='dock']]:[transform:none]
    [&[data-sidebar-right-open]_[data-dockkit-host='dock']]:visible
    [&[data-sidebar-right-open]_[data-dockkit-host='dock']]:[transition:transform_300ms_var(--ease-in-out)]
    [&[data-sidebar-right-open]_[data-dockkit-empty]]:[transform:none]
    [&[data-sidebar-right-open]_[data-dockkit-empty]]:visible
    [&[data-sidebar-right-open]_[data-dockkit-empty]]:[transition:transform_300ms_var(--ease-in-out)]
    [&[data-sidebar-right-open]_[data-dockkit-divider]]:[transform:none]
    [&[data-sidebar-right-open]_[data-dockkit-divider]]:visible
    [&[data-sidebar-right-open]_[data-dockkit-divider]]:[transition:transform_300ms_var(--ease-in-out)]
    starting:[&[data-sidebar-right-opening]_[data-dockkit-host='dock']]:[transform:translateX(var(--dsh-sidebar-width))]
    starting:[&[data-sidebar-right-opening]_[data-dockkit-empty]]:[transform:translateX(var(--dsh-sidebar-width))]
    starting:[&[data-sidebar-right-opening]_[data-dockkit-divider]]:[transform:translateX(var(--dsh-sidebar-width))]
    data-[sidebar-right-panel=fullscreen]:[--dsh-dockkit-dock-layer:40]
    [[data-windows-titlebar]_&[data-sidebar-right-panel='fullscreen']]:[max-width:calc(100vw_-_var(--dsh-windows-sidebar-width))]
    [[data-windows-titlebar]_&[data-sidebar-right-panel='fullscreen']_[data-dockkit-column='0'][data-dockkit-pane]]:[border-radius:var(--dsh-windows-content-radius)_0_0_0]
    [[data-windows-titlebar]_&[data-sidebar-right-panel='fullscreen']_[data-dockkit-column='0'][data-dockkit-pane]]:
    [[data-platform='darwin']_&[data-sidebar-right-panel='fullscreen']_[data-dockkit-host='dock'][data-dockkit-column='0']]:[--dsh-dockkit-strip-inline-start:88px]
    [[data-platform='darwin']_&[data-sidebar-right-panel='fullscreen']_[data-dockkit-host='dock'][data-dockkit-column='1']]:[--dsh-dockkit-strip-inline-start:10px]
    [[data-platform='darwin'][data-fullscreen]_&[data-sidebar-right-panel='fullscreen']_[data-dockkit-host='dock'][data-dockkit-column='0']]:[--dsh-dockkit-strip-inline-start:10px]
    motion-reduce:[&_[data-dockkit-host='dock']]:transition-none
    motion-reduce:[&_[data-dockkit-empty]]:transition-none motion-reduce:[&_[data-dockkit-divider]]:transition-none
    motion-reduce:[&[data-sidebar-right-open]_[data-dockkit-host='dock']]:transition-none
    motion-reduce:[&[data-sidebar-right-open]_[data-dockkit-empty]]:transition-none
    motion-reduce:[&[data-sidebar-right-open]_[data-dockkit-divider]]:transition-none
    [&_[data-dockkit-pane][data-sidebar-right-flash]]:relative
    [&_[data-dockkit-pane][data-sidebar-right-flash]::after]:content-['']
    [&_[data-dockkit-pane][data-sidebar-right-flash]::after]:absolute
    [&_[data-dockkit-pane][data-sidebar-right-flash]::after]:inset-0
    [&_[data-dockkit-pane][data-sidebar-right-flash]::after]:z-7
    [&_[data-dockkit-pane][data-sidebar-right-flash]::after]:pointer-events-none
    [&_[data-dockkit-pane][data-sidebar-right-flash]::after]:ring-2 [&_[data-dockkit-pane][data-sidebar-right-flash]::after]:ring-ring [&_[data-dockkit-float][data-sidebar-right-flash]]:ring-2 [&_[data-dockkit-float][data-sidebar-right-flash]]:ring-ring`,
  collapseGlyph: '[transform:scaleX(-1)]',
  panelBody: `flex flex-auto min-h-0
    [@media(pointer:coarse)]:[&_[data-dockkit-split-control]:has(>[data-dockkit-split-blocked])]:invisible`,
  unavailable: 'm-0 p-3 text-muted-foreground [font-size:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))]',
  tabTitle: 'contents',
  tabBody: 'flex flex-col h-full min-h-0 min-w-0 overflow-hidden',
}

export default styles
