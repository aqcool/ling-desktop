/** Tailwind utilities for viewer-seat. */
const styles = {
  seat: `inline-flex items-center gap-1 px-1.5 py-0 text-muted-foreground whitespace-nowrap
    [&[aria-disabled='true']]:cursor-default [&[aria-disabled='true']]:opacity-65`,
  value: 'overflow-hidden text-ellipsis',
  note: 'text-xs opacity-85',
}

export default styles
