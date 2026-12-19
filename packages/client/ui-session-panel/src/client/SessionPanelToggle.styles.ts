/** Tailwind utilities for SessionPanelToggle. */
const styles = {
  trigger: `ling-session-panel-toggle-trigger relative flex-none [--motion:400ms_cubic-bezier(0.2,0,0,1)]
    text-muted-foreground [&[aria-expanded='true']]:text-foreground [&[aria-expanded='true']]:bg-accent
    [@media(hover:hover)]:[&[aria-expanded='true']:hover:not(:disabled)]:text-foreground
    [@media(hover:hover)]:[&[aria-expanded='true']:hover:not(:disabled)]:[background:var(--secondary)]
    [@media(hover:hover)]:[&[aria-disabled='true']:hover:not(:disabled)]:bg-transparent
    [&[aria-disabled='true']]:cursor-default [&[aria-disabled='true']]:opacity-40 motion-reduce:[--motion:0s]`,
  name: 'absolute w-px h-px overflow-hidden [clip-path:inset(50%)] whitespace-nowrap',
  collapse: `ling-session-panel-toggle-collapse grid [grid-template-columns:1fr] overflow-x-clip
    [transition:grid-template-columns_var(--motion)] [&>*]:flex [&>*]:items-center [&>*]:min-w-0
    [&>*]:whitespace-nowrap [&>*]:[transition:padding_var(--motion),opacity_var(--motion),visibility_var(--motion)]
    [&>*>*]:flex-none data-[collapsed]:[grid-template-columns:0fr] [&[data-collapsed]>*]:px-0
    [&[data-collapsed]>*]:opacity-0 [&[data-collapsed]>*]:invisible`,
  glyph: 'ling-session-panel-toggle-glyph [&>*]:px-1.5',
  trace: 'motion-safe:[stroke-dasharray:1] [stroke-dashoffset:0]',
  part: `ling-session-panel-toggle-part [&>*]:relative [&>*]:px-2 [&>*]:text-sm starting:[grid-template-columns:0fr]
    starting:[&>*]:px-0 starting:[&>*]:opacity-0 [&>*::before]:content-[''] [&>*::before]:absolute
    [&>*::before]:left-0 [&>*::before]:w-px [&>*::before]:h-[11px]
    [&>*::before]:[background:var(--input)] [&>*::before]:opacity-0
    [&>*::before]:[transition:opacity_var(--motion)]
    [.ling-session-panel-toggle-part:not([data-collapsed])~&>*::before]:opacity-100`,
  icon: 'inline-flex items-center',
  title: `ling-session-panel-toggle-title [&>*]:ps-[5px] [@media(max-width:767px)]:hidden
    [@media_not_(max-width:767px)]:[&:not([data-collapsed])]:self-baseline
    [@media_not_(max-width:767px)]:[&:not([data-collapsed])]:leading-[1]`,
  count: `[width:calc(var(--digits)_*_1ch)] ms-[5px] text-xs font-medium tabular-nums
    [transition:width_var(--motion),margin_var(--motion)] empty:ms-0
    [@media_not_(max-width:767px)]:[.ling-session-panel-toggle-title:not([data-collapsed])+&]:self-baseline
    before:content-[''] before:inline-block [&>*]:inline-block
    [&>*]:animate-in
    [.ling-session-panel-toggle-collapse[data-collapsed]_&>*]:animate-none motion-reduce:[&>*]:animate-none`,
  glow: `absolute inset-0 overflow-clip [border-radius:inherit] text-muted-foreground
    inset-ring-1 inset-ring-ring pointer-events-none
    opacity-0 [transition:opacity_var(--motion)] [.ling-session-panel-toggle-trigger[data-running]_&]:opacity-100`,
  track: `[--ring:1px] hidden box-border absolute inset-0 [padding:var(--ring)] overflow-clip [border-radius:inherit]
    [mask:linear-gradient(#000_0_0)_content-box_exclude,linear-gradient(#000_0_0)] opacity-40 data-[active]:block
    motion-reduce:data-[active]:hidden`,
  beadHead: 'absolute top-0 left-0 [aspect-ratio:1] rounded-full  bg-current',
  beadTail: `absolute top-0 left-0 [aspect-ratio:1] rounded-full 
    [background:radial-gradient(closest-side,currentColor_0%,transparent_100%)]`,
}

export default styles
