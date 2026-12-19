/** Tailwind utilities for CommitMenu. */
const styles = {
  anchor: '[flex:0_1_auto] min-w-0',
  trigger: `inline-flex [flex:0_1_auto] items-center gap-1 box-border min-w-0 max-w-full h-7 pl-2 pr-1.5 py-0
    whitespace-nowrap [&[aria-expanded='true']]:bg-accent focus-visible:[outline-offset:-2px] [&_svg]:flex-none`,
  triggerName: '[.ling-commit-menu-chosen_&]:[font-family:var(--font-mono)] min-w-0 overflow-hidden text-ellipsis',
  menu: '[width:min(400px,calc(100vw_-_24px))]',
  rows: 'max-h-[360px] overflow-auto p-1 text-foreground text-xs',
  option: 'flex items-center gap-2 w-full min-w-0',
  allTitle: 'flex-1 min-w-0',
  sha: 'flex-none text-muted-foreground [font-family:var(--font-mono)]',
  title: 'flex-1 min-w-0 overflow-hidden text-ellipsis whitespace-nowrap',
  meta: 'flex-none text-muted-foreground text-xs',
  check: 'inline-flex flex-none text-primary',
  unchecked: 'invisible',
  label: 'px-2 pt-1.5 pb-1 text-muted-foreground text-xs leading-[15px]',
  status: 'flex items-center gap-2 px-2 py-3 text-muted-foreground',
  note: 'p-2 text-muted-foreground text-xs leading-4',
  rejected: 'px-3 py-2 [border-top:1px_solid_var(--input)] text-muted-foreground text-xs leading-4',
  chosen: 'ling-commit-menu-chosen',
}

export default styles
