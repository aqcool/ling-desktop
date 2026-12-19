/** Tailwind utilities for SettingsRoot. */
const styles = {
  triggerRow: 'ling-settings-root-trigger-row relative flex-none flex items-center gap-2 w-auto mx-[var(--dsh-sidebar-paint-inset)] my-1',
  noticeRow: 'relative h-0',
  notice: 'absolute [inset-inline:0] bottom-0 z-1',
  railRow: `[.ling-settings-root-trigger-row&]:w-9 [.ling-settings-root-trigger-row&]:mx-0
    [.ling-settings-root-trigger-row&]:mt-2 [.ling-settings-root-trigger-row&]:mb-2.5`,
  trigger: `ling-settings-root-trigger flex-1 min-w-0 flex items-center justify-start font-normal [gap:var(--dsh-sidebar-label-gap)] w-auto h-8
    m-0 px-[var(--dsh-sidebar-row-padding)] py-0 has-[>svg]:px-[var(--dsh-sidebar-row-padding)] box-border
    overflow-hidden [font-family:inherit] text-[length:var(--ui-font-size,var(--text-base))]`,
  rail: `[.ling-settings-root-trigger&]:flex-none [.ling-settings-root-trigger&]:w-9 [.ling-settings-root-trigger&]:h-9
    [.ling-settings-root-trigger&]:m-0 [.ling-settings-root-trigger&]:justify-center
    [.ling-settings-root-trigger&]:gap-0 [.ling-settings-root-trigger&]:p-0 [.ling-settings-root-trigger&]:has-[>svg]:px-0
    [.ling-settings-root-trigger&]:[border-inline:0] [.ling-settings-root-trigger&]:[background-clip:border-box]`,
  triggerLabel: 'overflow-hidden whitespace-nowrap',
  overlay: `fixed inset-0 z-1000 box-border [padding-top:var(--dsh-frame-chrome-top,0px)]
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:absolute
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:h-full
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:bg-popover`,
  panel: `grid [grid-template-columns:var(--dsh-frame-sidebar-width,280px)_minmax(0,1fr)] [grid-template-rows:auto_minmax(0,1fr)]
    [grid-template-areas:'title_content'_'nav_content'] h-full overflow-hidden
    [background:var(--sidebar)] text-foreground
    
    focus:outline-none
    [@media(max-width:1023px)]:[grid-template-columns:68px_minmax(0,1fr)]
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:[grid-template-columns:minmax(0,1fr)_auto]
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:[grid-template-rows:auto_auto_minmax(0,1fr)]
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:[grid-template-areas:'title_header'_'nav_nav'_'options_options']
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:bg-popover`,
  dragBand: 'absolute [inset:0_0_auto] h-11 pointer-events-none',
  navTitle: `[grid-area:title] px-[calc(var(--dsh-sidebar-inline-padding)+var(--dsh-sidebar-paint-inset))] pt-11 pb-4 text-base leading-6 font-medium
    [@media(max-width:1023px)]:px-2 [@media(max-width:1023px)]:pt-15 [@media(max-width:1023px)]:pb-3
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:pl-4
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:pr-0
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:pt-5.5
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:pb-0
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:overflow-hidden
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:whitespace-nowrap
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:text-ellipsis`,
  titleText: 'hidden [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform="darwin"])_&]:inline',
  nav: '[grid-area:nav] min-h-0 flex flex-col',
  navList: `flex flex-col min-h-0 overflow-y-auto px-[calc(var(--dsh-sidebar-inline-padding)+var(--dsh-sidebar-paint-inset))] pt-0 pb-3
    [@media(max-width:1023px)]:px-2 [@media(max-width:1023px)]:gap-1
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:flex-row
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:gap-1
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:px-4
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:pt-3
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:pb-3.5
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:overflow-x-auto
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:overflow-y-hidden
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:overscroll-none
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:[scrollbar-width:none]
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&::-webkit-scrollbar]:hidden`,
  groupTitle: `px-[var(--dsh-sidebar-row-padding)] pt-0 pb-2 text-sm font-medium
    text-muted-foreground [&:not(:first-child)]:mt-4.5
    [@media(max-width:1023px)]:first:hidden
    [@media(max-width:1023px)]:[&:not(:first-child)]:[border-top:1px_solid_var(--border)]
    [@media(max-width:1023px)]:[&:not(:first-child)]:mt-3
    [@media(max-width:1023px)]:[&:not(:first-child)]:[font-size:0]
    [@media(max-width:1023px)]:[&:not(:first-child)]:leading-[0]
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:hidden`,
  back: `flex-none flex items-center justify-start font-medium gap-[var(--dsh-sidebar-label-gap)] h-8 px-[var(--dsh-sidebar-row-padding)] py-0 box-border [font-family:inherit]
    text-[length:var(--ui-font-size,var(--text-sm))] leading-5 text-left [transition:background-color_140ms_ease,color_140ms_ease]
    w-full [&>[aria-hidden]]:w-4 [&>[aria-hidden]]:text-lg [@media(max-width:1023px)]:mx-auto
    [@media(max-width:1023px)]:w-10 [@media(max-width:1023px)]:h-10 [@media(max-width:1023px)]:p-0
    [@media(max-width:1023px)]:justify-center
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:hidden`,
  navCell: `ling-settings-root-nav-cell flex-none flex items-center justify-start font-normal gap-[var(--dsh-sidebar-label-gap)] h-8 px-[var(--dsh-sidebar-row-padding)] py-0 box-border [font-family:inherit]
    text-[length:var(--ui-font-size,var(--text-sm))] leading-5 text-left [transition:background-color_140ms_ease,color_140ms_ease]
    [@media(max-width:1023px)]:mx-auto [@media(max-width:1023px)]:w-10 [@media(max-width:1023px)]:h-10
    [@media(max-width:1023px)]:p-0 [@media(max-width:1023px)]:justify-center
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:[flex:1_0_auto]
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:justify-center
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:w-auto
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:min-w-27
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:h-10
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:px-3.5
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:py-0`,
  active: '[.ling-settings-root-nav-cell&]:bg-accent',
  navIcon: 'flex flex-none',
  navLabel: `flex-1 min-w-0 overflow-hidden whitespace-nowrap text-ellipsis [@media(max-width:1023px)]:absolute
    [@media(max-width:1023px)]:w-px [@media(max-width:1023px)]:h-px [@media(max-width:1023px)]:[clip:rect(0_0_0_0)]
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:flex-none
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:static
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:w-auto
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:h-auto
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:[clip:auto]`,
  content: `[grid-area:content] flex flex-col min-w-0 min-h-0 ml-0 mr-1 my-1 overflow-hidden
    [border:1px_solid_var(--border)]
    [border-radius:var(--dsh-frame-panel-radius,var(--radius-md))] 
    bg-popover [html[data-platform='win32']_&]:ml-0
    [html[data-platform='win32']_&]:mr-1.5 [html[data-platform='win32']_&]:my-1.5
    [@media(max-width:1023px)]:[html[data-platform='darwin']_&]:mt-16
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:contents`,
  header: `[grid-area:header] flex-none flex items-center justify-end gap-2 h-12 px-3.5 py-0 box-border
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:h-auto
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:pl-2.5
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:pr-4
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:pt-5
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:pb-0`,
  actions: `hidden min-w-0 items-center justify-end gap-2 ml-auto
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:flex`,
  close: `hidden flex-none
    [@media(max-width:767px)]:[html:not([data-windows-titlebar]):not([data-platform='darwin'])_&]:inline-flex`,
  options: '[grid-area:options] flex-1 min-w-0 min-h-0 overflow-y-auto [scrollbar-gutter:stable]',
  page: `max-w-[832px] mx-auto px-8 pt-15 pb-10 box-border text-sm leading-5 [@media(max-width:1023px)]:px-4
    [@media(max-width:1023px)]:pt-0 [@media(max-width:1023px)]:pb-8`,
  hiddenLabel: 'absolute w-px h-px overflow-hidden [clip:rect(0_0_0_0)] whitespace-nowrap',
}

export default styles
