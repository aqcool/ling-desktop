/** Tailwind utilities for BaseMenu. */
const styles = {
  anchor: 'min-w-[3.5em] [flex:0_1_auto] [max-width:min(60%,320px)]',
  headAnchor: 'min-w-[3.5em] [flex:0_1000000_auto]',
  trigger: `inline-flex items-center gap-1 box-border max-w-full h-6.5 pl-2 pr-1.5 py-0
    [font-family:var(--font-mono)] [&[aria-expanded='true']]:bg-accent
    focus-visible:[outline-offset:-2px] [&_svg]:flex-none`,
  triggerName: `min-w-0 overflow-hidden text-ellipsis whitespace-nowrap [.ling-base-menu-missing_&]:text-muted-foreground
    [.ling-base-menu-missing_&]:[text-decoration:line-through]`,
  warning: 'text-amber-500',
  menu: '[width:min(380px,calc(100vw_-_24px))]',
  root: 'flex flex-col box-border w-full min-w-0 min-h-0 text-foreground text-xs',
  rows: 'max-h-[320px] overflow-auto px-1 pt-0 pb-1',
  label: 'px-2 pt-1.5 pb-1 text-muted-foreground text-xs leading-[15px]',
  option: 'flex items-center gap-2 min-w-0',
  name: 'min-w-0 overflow-hidden [font-family:var(--font-mono)] text-ellipsis whitespace-nowrap',
  tag: `flex-none px-[5px] py-0 rounded-sm bg-accent text-muted-foreground text-xs
    leading-4`,
  check: 'flex-none ml-auto text-primary',
  status: 'flex items-center gap-2 px-2 py-3 text-muted-foreground',
  note: `px-3 py-2 [border-top:1px_solid_var(--input)] text-muted-foreground
    text-xs leading-4`,
  missing: 'ling-base-menu-missing',
}

export default styles
