/** Tailwind utilities for settings. */
const styles = {
  section: 'min-w-0 px-0 py-4',
  heading: 'm-0 text-sm font-medium leading-[1.5] text-foreground',
  rows: '[&>*+*]:[border-top:1px_solid_var(--border)] [&_input]:tabular-nums',
  switch: 'flex flex-col gap-1.5 px-0 py-3',
  head: 'flex items-start gap-4',
  label: 'flex-1 min-w-0 text-sm font-medium leading-[1.5] text-foreground',
  hint: 'm-0 text-xs leading-[1.5] text-muted-foreground',
}

export default styles
