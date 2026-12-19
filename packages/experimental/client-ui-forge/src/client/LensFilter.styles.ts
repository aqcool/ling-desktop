/** Tailwind utilities for LensFilter. */
const styles = {
  trigger: `inline-flex flex-none items-center gap-1 max-w-[220px] h-7 pl-2 pr-1.5 py-0 whitespace-nowrap
    [&[aria-expanded='true']]:bg-accent data-[active]:[background:var(--secondary)]
    data-[active]:text-primary
    [@media(hover:hover)]:[&:not([data-active]):hover]:bg-accent focus-visible:[outline-offset:-1px]`,
  label: 'min-w-0 overflow-hidden text-ellipsis',
  count: 'flex-none text-xs opacity-80',
  spin: 'flex-none',
  row: 'flex items-center gap-4 w-full',
  rowLabel: 'flex-1 min-w-0 overflow-hidden text-ellipsis',
  rowCount: 'flex-none text-muted-foreground text-xs',
}

export default styles
