/** Tailwind utilities for SessionList. */
const styles = {
  icon: 'inline-flex flex-none items-center justify-center h-5 text-muted-foreground',
  hover: 'flex flex-col gap-2',
  hoverItem: 'flex items-start gap-2 min-w-0',
  hoverIcon: `inline-flex flex-none items-center h-4 text-muted-foreground
    data-[tone=merged]:text-green-500
    data-[tone=closed]:text-destructive`,
  hoverBody: 'flex flex-col min-w-0',
  hoverBranch: `overflow-hidden text-foreground text-xs leading-4 text-ellipsis
    whitespace-nowrap [font-family:var(--font-mono)]`,
  hoverTitle: `overflow-hidden text-foreground text-xs leading-4 text-ellipsis
    whitespace-nowrap`,
  hoverNote: `text-muted-foreground text-xs leading-4
    [&_[data-checks='failure']]:text-destructive`,
  hoverMore: 'text-muted-foreground text-xs leading-4',
  hoverSeparator: 'mx-1 my-0',
  visuallyHidden: 'absolute w-px h-px overflow-hidden [clip-path:inset(50%)] whitespace-nowrap',
}

export default styles
