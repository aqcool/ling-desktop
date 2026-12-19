/** Tailwind utilities for FileLabel. */
const styles = {
  label: 'relative flex min-w-0',
  parts: 'flex flex-wrap items-baseline gap-x-1.5 min-w-0 max-h-[1.5em] max-h-[1lh] overflow-hidden whitespace-nowrap',
  name: 'overflow-hidden text-ellipsis [flex:0_1_auto] min-w-0 text-foreground',
  directory: `overflow-hidden text-ellipsis [flex:1_1_0] [min-width:var(--forge-directory-floor)]
    text-muted-foreground text-xs`,
  visuallyHidden: 'absolute w-px h-px overflow-hidden [clip-path:inset(50%)] whitespace-nowrap',
}

export default styles
