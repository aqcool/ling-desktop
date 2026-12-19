/** Tailwind utilities for RecoveryCard. */
const styles = {
  panel: `ling-recovery-card-panel 
    absolute
    [top:calc(var(--dsh-frame-chrome-top,0px)_+_84px)] right-4 z-900 box-border flex flex-col gap-4
    [width:min(320px,calc(100%_-_32px))] [max-height:calc(100%_-_var(--dsh-frame-chrome-top,0px)_-_100px)]
    overflow-hidden p-4 rounded-lg bg-popover
    text-foreground shadow-lg text-sm leading-5 [&>*]:flex-none
    focus-visible:[outline:3px_solid_var(--ring,var(--primary))]
    focus-visible:outline-offset-2 [&:focus:not(:focus-visible)]:outline-none [@media(max-width:480px)]:left-3
    [@media(max-width:480px)]:right-3 [@media(max-width:480px)]:w-auto`,
  section: `ling-recovery-card-section [&>*]:flex-none [.ling-recovery-card-panel>&]:[flex:0_1_auto]
    [.ling-recovery-card-panel>&]:min-h-0 flex flex-col gap-2 [.ling-recovery-card-section+&]:pt-4
    [.ling-recovery-card-section+&]:[border-top:1px_solid_var(--border)]`,
  list: `[.ling-recovery-card-section>&]:[flex:0_1_auto] [.ling-recovery-card-section>&]:min-h-0 flex flex-col gap-1
    max-h-[232px] m-0 pl-0 pr-1 py-0 overflow-y-auto overscroll-contain [list-style:none] [&>li]:flex-none
    [.ling-recovery-card-run_&]:max-h-30`,
  header: 'flex items-center justify-between gap-2',
  heading: `m-0 text-sm font-medium leading-5.5
    focus-visible:[outline:3px_solid_var(--ring,var(--primary))]
    focus-visible:outline-offset-2 [&:focus:not(:focus-visible)]:outline-none`,
  hint: 'm-0 text-muted-foreground',
  row: 'flex items-center gap-2 min-h-6 [@media(pointer:coarse)]:min-h-8',
  check: `min-w-0 text-sm [&>span:last-child]:overflow-hidden [&>span:last-child]:text-ellipsis
    [&>span:last-child]:whitespace-nowrap`,
  title: `overflow-hidden text-ellipsis whitespace-nowrap flex-1 min-w-0 p-0 text-left
    hover:text-primary hover:underline focus-visible:underline`,
  dot: 'flex-none',
  status: 'flex-none text-muted-foreground',
  failed: 'text-destructive',
  visuallyHidden: 'absolute w-px h-px [margin:-1px] p-0 overflow-hidden [clip-path:inset(50%)] whitespace-nowrap border-0',
  reason: 'ml-4.5 mr-0 my-0 text-muted-foreground wrap-anywhere',
  actions: 'flex flex-wrap justify-end gap-2',
  earlier: 'gap-4 overflow-y-auto overscroll-contain',
  run: `ling-recovery-card-run flex flex-none flex-col gap-2 [.ling-recovery-card-run+&]:pt-4
    [.ling-recovery-card-run+&]:[border-top:1px_solid_var(--border)]`,
  track: 'h-1 overflow-hidden rounded-sm [background:var(--border)]',
  fill: `h-full [border-radius:inherit] [background:var(--primary)] [transition:width_200ms_ease-out]
    motion-reduce:transition-none`,
}

export default styles
