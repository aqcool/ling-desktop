/** Tailwind utilities for AppFrame. */
const styles = {
  frame: `ling-app-frame-frame relative grid [grid-template-rows:minmax(0,1fr)_auto] h-full box-border overflow-hidden
    [padding-inline:var(--dsh-frame-left)_var(--dsh-frame-inset)] [background:var(--sidebar)]
    data-[animating]:[transition:grid-template-columns_300ms_var(--ease-in-out)]
    data-[dragging]:transition-none [[data-windows-titlebar]_&]:[--dsh-windows-content-radius:16px]
    [[data-windows-titlebar]_&]:[padding-top:var(--dsh-windows-titlebar-height)]
    [[data-windows-titlebar]_&::before]:content-[''] [[data-windows-titlebar]_&::before]:absolute
    [[data-windows-titlebar]_&::before]:[inset:0_0_auto]
    [[data-windows-titlebar]_&::before]:[height:var(--dsh-windows-titlebar-height)]
    [[data-windows-titlebar]_&::before]:[background:var(--sidebar)]
    [[data-windows-titlebar]_&::before]:[-webkit-app-region:drag] motion-reduce:data-[animating]:transition-none
    [[data-platform='darwin']_&[data-sidebar-collapsed]]:[--dsh-frame-leading-clearance:160px]
    [[data-platform='darwin'][data-fullscreen]_&[data-sidebar-collapsed]]:[--dsh-frame-leading-clearance:84px]
    data-[rightbar-fullscreen]:transition-none data-[rightbar-instant]:transition-none
    data-[sidebar-drawer]:[--dsh-frame-leading-clearance:84px] data-[sidebar-drawer]:overflow-clip
    [html:not([data-platform])_&[data-sidebar-drawer]]:[--dsh-frame-leading-clearance:48px]
    [[data-platform='darwin']_&[data-sidebar-drawer]]:[--dsh-frame-leading-clearance:160px]
    [[data-platform='darwin'][data-fullscreen]_&[data-sidebar-drawer]]:[--dsh-frame-leading-clearance:84px]`,
  sidebarCol: `[grid-column:1] [grid-row:1] min-w-0 overflow-hidden [background:var(--sidebar)]
    [.ling-app-frame-frame[data-sidebar-drawer]_&]:absolute
    [.ling-app-frame-frame[data-sidebar-drawer]_&]:[grid-area:auto]
    [.ling-app-frame-frame[data-sidebar-drawer]_&]:[inset:0_auto_0_0]
    [.ling-app-frame-frame[data-sidebar-drawer]_&]:z-71 [.ling-app-frame-frame[data-sidebar-drawer]_&]:box-border
    [.ling-app-frame-frame[data-sidebar-drawer]_&]:[transform:none]
    [.ling-app-frame-frame[data-sidebar-drawer]_&]:visible
    [.ling-app-frame-frame[data-sidebar-drawer]_&]:[transition:transform_300ms_var(--ease-in-out)]
    [.ling-app-frame-frame[data-sidebar-drawer][data-sidebar-collapsed]_&]:[transform:translateX(-100%)]
    [.ling-app-frame-frame[data-sidebar-drawer][data-sidebar-collapsed]_&]:invisible
    [.ling-app-frame-frame[data-sidebar-drawer][data-sidebar-collapsed]_&]:[transition:transform_300ms_var(--ease-in-out),visibility_0s_linear_300ms]
    [.ling-app-frame-frame[data-sidebar-drawer][data-sidebar-instant]_&]:transition-none
    motion-reduce:[.ling-app-frame-frame[data-sidebar-drawer]_&]:transition-none
    motion-reduce:[.ling-app-frame-frame[data-sidebar-drawer][data-sidebar-collapsed]_&]:transition-none`,
  surface: `[grid-column:2_/_-1] [grid-row:1] grid [grid-template-columns:subgrid] [grid-template-rows:minmax(0,1fr)]
    min-w-0 min-h-0 [margin-block:var(--dsh-frame-inset)] overflow-clip bg-background
    data-[inset]:[border-radius:var(--dsh-frame-panel-radius,var(--radius-md))]
    data-[inset]:shadow-sm
    [&[data-inset]::after]:content-[''] [&[data-inset]::after]:[grid-area:1_/_1_/_-1_/_-1]
    [&[data-inset]::after]:z-10 [&[data-inset]::after]:pointer-events-none
    [&[data-inset]::after]:[border:1px_solid_var(--border)]
    [&[data-inset]::after]:[border-radius:inherit] 
    [.ling-app-frame-frame[data-rightbar-fullscreen]_&]:overflow-visible`,
  rightbarCol: `[.ling-app-frame-frame[data-rightbar-fullscreen]_&]:[left:var(--dsh-frame-inset)]
    [.ling-app-frame-frame[data-rightbar-fullscreen]_&]:[margin-block:calc(-1_*_var(--dsh-frame-inset))]
    [grid-column:2] [grid-row:1] relative min-w-0 overflow-visible`,
  centerCol: '[grid-column:1] [grid-row:1] min-w-0 flex flex-col overflow-hidden',
  mainPanel: `flex flex-col flex-1 min-w-0 min-h-0
    [.ling-app-frame-frame[data-sidebar-drawer]_&[data-global-panel]]:[padding-top:max(0px,calc(48px_-_var(--dsh-frame-top-clearance,0px)))]`,
  leadingSeat: `[[data-platform='darwin'][data-fullscreen]_&]:left-3 absolute top-[11px] left-22 z-15 flex items-center
    [.ling-app-frame-frame[data-sidebar-drawer]_&]:top-[11px]
    [.ling-app-frame-frame[data-sidebar-drawer]_&]:left-3
    [[data-platform='darwin']_.ling-app-frame-frame[data-sidebar-drawer]_&]:left-22
    [[data-platform='darwin'][data-fullscreen]_.ling-app-frame-frame[data-sidebar-drawer]_&]:left-3`,
  handle: `absolute [grid-area:1_/_1_/_2_/_-1] [inset-block:var(--dsh-frame-inset)] w-2 [margin-left:-4px]
    cursor-col-resize z-11 touch-none
    [.ling-app-frame-frame[data-animating]_&]:[transition:left_300ms_var(--ease-in-out)]
    [.ling-app-frame-frame[data-dragging]_&]:transition-none
    [.ling-app-frame-frame[data-rightbar-fullscreen]_&]:transition-none
    [.ling-app-frame-frame[data-rightbar-instant]_&]:transition-none
    motion-reduce:[.ling-app-frame-frame[data-animating]_&]:transition-none`,
  drawerMask: `absolute [inset:var(--dsh-frame-chrome-top,0px)_0_0] z-70 [background:rgb(0_0_0_/_50%)]
    [backdrop-filter:none] opacity-0 pointer-events-none
    [transition:opacity_300ms_var(--ease-in-out)]
    [.ling-app-frame-frame[data-sidebar-drawer]:not([data-sidebar-collapsed])_&]:opacity-100
    [.ling-app-frame-frame[data-sidebar-drawer]:not([data-sidebar-collapsed])_&]:pointer-events-auto
    motion-reduce:transition-none`,
  bottomRow: `[grid-column:1_/_-1] [margin-inline:calc(-1_*_var(--dsh-frame-left))_calc(-1_*_var(--dsh-frame-inset))] min-w-0
    min-h-0 overflow-auto bg-background`,
  overlayLayer: 'absolute inset-0 z-20 pointer-events-none [&>*]:pointer-events-auto',
}

export default styles
