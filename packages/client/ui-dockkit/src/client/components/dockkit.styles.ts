/** Tailwind utilities for dockkit. */
const styles = {
  split: 'flex flex-auto min-w-0 min-h-0',
  splitRow: 'ling-dockkit-split-row flex-row',
  splitColumn: 'ling-dockkit-split-column flex-col',
  splitCell: 'flex basis-0 min-w-0 min-h-0',
  divider: `relative z-1 flex-none touch-none [&::before]:content-[''] [&::before]:absolute [&::after]:content-['']
    [&::after]:absolute [&::before]:[background:var(--border)] [.ling-dockkit-split-row>&]:w-2 [.ling-dockkit-split-row>&]:-mx-1
    [.ling-dockkit-split-row>&]:cursor-col-resize [.ling-dockkit-split-row>&::before]:top-0
    [.ling-dockkit-split-row>&::before]:bottom-0 [.ling-dockkit-split-row>&::before]:[left:calc(50%_-_0.25px)]
    [.ling-dockkit-split-row>&::before]:w-px [.ling-dockkit-split-row>&::after]:top-0
    [.ling-dockkit-split-row>&::after]:bottom-0 [.ling-dockkit-split-row>&::after]:left-0
    [.ling-dockkit-split-row>&::after]:right-0 [.ling-dockkit-split-column>&]:h-2 [.ling-dockkit-split-column>&]:-my-1
    [.ling-dockkit-split-column>&]:cursor-row-resize [.ling-dockkit-split-column>&::before]:left-0
    [.ling-dockkit-split-column>&::before]:right-0 [.ling-dockkit-split-column>&::before]:[top:calc(50%_-_0.25px)]
    [.ling-dockkit-split-column>&::before]:h-px [.ling-dockkit-split-column>&::after]:left-0
    [.ling-dockkit-split-column>&::after]:right-0 [.ling-dockkit-split-column>&::after]:top-0
    [.ling-dockkit-split-column>&::after]:bottom-0 [&::after]:opacity-0
    [&::after]:[transition:opacity_120ms_ease-out] [@media(hover:hover)]:[&:hover::after]:opacity-100
    [.ling-dockkit-split-row>&::after]:[background:linear-gradient(to_bottom,transparent,var(--muted-foreground)_50%,transparent)_center_/_1px_100%_no-repeat]
    [.ling-dockkit-split-column>&::after]:[background:linear-gradient(to_right,transparent,var(--muted-foreground)_50%,transparent)_center_/_100%_1px_no-repeat]`,
  surface: 'flex flex-auto min-w-0 min-h-0',
  tabLayout: 'grid flex-auto [grid-template-rows:minmax(0,1fr)] min-w-0 min-h-0',
  tabCell: 'ling-dockkit-tab-cell flex min-w-0 min-h-0 [z-index:var(--dsh-dockkit-dock-layer,10)] [&[hidden]]:hidden',
  emptyTabHost: 'flex min-w-0 min-h-0 [z-index:var(--dsh-dockkit-dock-layer,10)] bg-background',
  floatingCell: 'w-0 h-0 [z-index:var(--dsh-dockkit-float-layer,60)]',
  gestureShield: 'fixed inset-0 z-61 pointer-events-auto touch-none',
  tabHost: `min-w-0 min-h-0 pointer-events-auto [&:not(.ling-dockkit-float)]:bg-background
    [.ling-dockkit-tab-cell[data-dockkit-host='dock'][data-dockkit-column='0']>&]:[border-left:1px_solid_var(--border)]`,
  tabHostHeader: 'flex-none',
  tabHostBody: 'relative min-w-0',
  tabLayoutDivider: `w-2 -ml-1 cursor-col-resize [z-index:calc(var(--dsh-dockkit-dock-layer,10)_+_1)] pointer-events-auto
    [&::before]:top-0 [&::before]:bottom-0 [&::before]:[left:calc(50%_-_0.25px)] [&::before]:w-px [&::after]:top-0
    [&::after]:bottom-0 [&::after]:left-0 [&::after]:right-0
    [&::after]:[background:linear-gradient(to_bottom,transparent,var(--muted-foreground)_50%,transparent)_center_/_1px_100%_no-repeat]`,
  pane: `flex flex-auto flex-col min-w-0 min-h-0 overflow-hidden focus:outline-none
    [:where(html[data-platform='darwin'])_&]:[-webkit-app-region:no-drag]`,
  float: `ling-dockkit-float focus:outline-none
    [html[data-windows-titlebar]_&]:[--dsh-dockkit-float-top:calc(var(--dsh-windows-titlebar-height)_+_20px)]
    [html[data-windows-titlebar][data-fullscreen]_&]:[--dsh-dockkit-float-top:20px] fixed
    [left:max(0px,min(var(--dsh-dockkit-float-x),100vw_-_var(--dsh-dockkit-float-width)))]
    [top:max(var(--dsh-dockkit-float-top,0px),min(var(--dsh-dockkit-float-y),100dvh_-_var(--dsh-dockkit-float-height)))]
    [width:min(var(--dsh-dockkit-float-width),100vw)]
    [height:min(var(--dsh-dockkit-float-height),100dvh_-_var(--dsh-dockkit-float-top,0px))] flex flex-col
    overflow-hidden bg-popover rounded-xl
     shadow-lg
    pointer-events-auto`,
  tabStrip: `flex w-full min-w-0 flex-none items-center gap-1 h-10 pr-2 pl-[var(--dsh-dockkit-strip-inline-start,10px)]
    touch-none`,
  stripTabs: `[--dsh-dockkit-strip-fade:24px] flex [flex:0_1_auto] w-auto justify-start items-center min-w-0 overflow-x-auto overflow-y-hidden bg-transparent rounded-none p-0 group-data-[orientation=horizontal]/tabs:h-9
    [scroll-behavior:smooth] [scroll-padding-inline:max(0px,min(var(--dsh-dockkit-strip-fade),calc(50%_-_50.5px)))]
    [scrollbar-width:none] touch-none [&::-webkit-scrollbar]:hidden
    [@supports(animation-timeline:scroll(self_inline))]:[animation-name:ling-dockkit-strip-fade-start,ling-dockkit-strip-fade-end]
    [@supports(animation-timeline:scroll(self_inline))]:[animation-timing-function:linear,linear]
    [@supports(animation-timeline:scroll(self_inline))]:[animation-fill-mode:both,both]
    [@supports(animation-timeline:scroll(self_inline))]:[animation-timeline:scroll(self_inline),scroll(self_inline)]
    [@supports(animation-timeline:scroll(self_inline))]:[animation-range:0_var(--dsh-dockkit-strip-fade),calc(100%_-_var(--dsh-dockkit-strip-fade))_100%]
    [@supports(animation-timeline:scroll(self_inline))]:[mask-image:linear-gradient(to_right,transparent,black_var(--dsh-dockkit-strip-fade-start),black_calc(100%_-_var(--dsh-dockkit-strip-fade-end)),transparent)]`,
  stripFill: '[flex:1_1_0] min-w-0',
  stripChrome: `flex flex-none gap-1 items-center h-8 ml-0
    [:where(html[data-platform='darwin'])_&]:[-webkit-app-region:no-drag]`,
  slot: `flex flex-none items-center justify-center w-2.5 h-7 [&::before]:content-[''] [&::before]:w-px
    [&::before]:h-3.5 [&::before]:[background:var(--border)]
    [.ling-dockkit-tab-active+&:not(.ling-dockkit-slot-caret)::before]:bg-transparent
    [&:not(.ling-dockkit-slot-caret):has(+.ling-dockkit-tab-active)::before]:bg-transparent`,
  slotCaret: `ling-dockkit-slot-caret [&::before]:w-0.5 [&::before]:h-5
    [&::before]:[background:var(--primary)]`,
  tab: `ling-dockkit-tab relative flex flex-[0_1_auto] items-center justify-start gap-1.5 min-w-25 max-w-[170px] h-7 px-2.5 py-0
    text-sm font-normal text-muted-foreground leading-none whitespace-nowrap
    rounded-md border-0 bg-muted cursor-pointer touch-none select-none hover:bg-accent
    data-[state=active]:bg-muted dark:data-[state=active]:bg-muted dark:data-[state=active]:border-transparent
    group-data-[variant=default]/tabs-list:data-[state=active]:shadow-none`,
  tabTitle: 'flex flex-auto gap-1.5 items-center min-w-0 overflow-hidden whitespace-nowrap leading-normal',
  tabClose: 'flex size-5 shrink-0 items-center justify-center p-0 text-muted-foreground',
  tabActive: 'ling-dockkit-tab-active text-foreground',
  tabQuiet: `ling-dockkit-tab-quiet min-w-0 text-foreground bg-transparent cursor-default hover:bg-transparent
    data-[state=active]:bg-transparent dark:data-[state=active]:bg-transparent`,
  tabDragging: 'opacity-50',
  iconButton: `inline-flex flex-none items-center justify-center w-7 h-7 p-1.5 [&_svg]:w-[15px] [&_svg]:h-[15px]
    disabled:opacity-40 disabled:cursor-default data-[dockkit-split-blocked]:pointer-events-none`,
  menuItem: 'px-[7px] py-1 [font-size:calc(max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))_-_1px)] text-left',
  paneBody: `relative flex-auto min-w-0 min-h-0 overflow-auto 
    `,
  empty: 'm-0 p-3 text-muted-foreground [font-size:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))]',
  dockScrim: `absolute inset-0 z-10 pointer-events-none
    [background:color-mix(in_srgb,var(--background)_72%,transparent)] [backdrop-filter:blur(6px)]
    animate-in`,
  dockHint: `ling-dockkit-dock-hint absolute z-10 flex box-border p-2 pointer-events-none
    data-[dockkit-dock-zone=center]:inset-0 data-[dockkit-dock-zone=left]:top-0
    data-[dockkit-dock-zone=left]:bottom-0 data-[dockkit-dock-zone=left]:left-0
    data-[dockkit-dock-zone=left]:w-[40%] data-[dockkit-dock-zone=right]:top-0
    data-[dockkit-dock-zone=right]:right-0 data-[dockkit-dock-zone=right]:bottom-0
    data-[dockkit-dock-zone=right]:w-[40%]
    [[data-dockkit-drop-zones='horizontal']_&[data-dockkit-dock-zone='left']]:w-1/2
    [[data-dockkit-drop-zones='horizontal']_&[data-dockkit-dock-zone='left']]:pr-1
    [[data-dockkit-drop-zones='horizontal']_&[data-dockkit-dock-zone='right']]:w-1/2
    [[data-dockkit-drop-zones='horizontal']_&[data-dockkit-dock-zone='right']]:pl-1
    data-[dockkit-dock-zone=top]:top-0 data-[dockkit-dock-zone=top]:right-0 data-[dockkit-dock-zone=top]:left-0
    data-[dockkit-dock-zone=top]:h-[40%] data-[dockkit-dock-zone=bottom]:right-0
    data-[dockkit-dock-zone=bottom]:bottom-0 data-[dockkit-dock-zone=bottom]:left-0
    data-[dockkit-dock-zone=bottom]:h-[40%]`,
  dockHintCard: `flex flex-auto flex-col gap-2 items-center justify-center min-w-0 min-h-0 p-3 overflow-hidden
    text-muted-foreground [border:1.5px_dashed_var(--border)]
    rounded-lg
    [transition:color_120ms_ease-out,background-color_120ms_ease-out,border-color_120ms_ease-out]
    animate-in
    [.ling-dockkit-dock-hint[data-dockkit-drop-active]_&]:text-muted-foreground
    [.ling-dockkit-dock-hint[data-dockkit-drop-active]_&]:[background:color-mix(in_srgb,var(--primary)_8%,transparent)]
    [.ling-dockkit-dock-hint[data-dockkit-drop-active]_&]:[border-color:var(--primary)]
    [&_svg]:flex-none [&_svg]:w-5 [&_svg]:h-5`,
  dockHintLabel: `max-w-full overflow-hidden [font-size:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))] font-medium leading-[1.4]
    whitespace-nowrap text-ellipsis`,
  floatHeader: 'cursor-move select-none',
  floatTitle: `ling-dockkit-float-title [flex:0_1_auto] [cursor:inherit] bg-transparent
    [@media(hover:hover)]:[.ling-dockkit-tab&:hover]:bg-transparent`,
  dockGlyph: '[transform:scaleX(-1)]',
  floatBody: `flex-auto min-h-0 overflow-auto 
    `,
  floatResize: `absolute right-0 bottom-0 w-5 h-5 cursor-nwse-resize touch-none [&::after]:content-[''] [&::after]:absolute
    [&::after]:right-1 [&::after]:bottom-1 [&::after]:[width:calc(var(--radius-xl)_-_4px)]
    [&::after]:[height:calc(var(--radius-xl)_-_4px)]
    [&::after]:[border-right:1.5px_solid_var(--muted-foreground)]
    [&::after]:[border-bottom:1.5px_solid_var(--muted-foreground)]
    [&::after]:[border-bottom-right-radius:calc(var(--radius-xl)_-_4px)] [&::after]:opacity-0
    [&::after]:[transition:opacity_120ms_ease-out] [&:active::after]:opacity-100
    [@media(hover:hover)]:[.ling-dockkit-float:hover_&::after]:opacity-100
    [@media(hover:hover)]:[&:hover::after]:[border-color:var(--muted-foreground)]`,
}

export default styles
