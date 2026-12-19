/** Tailwind utilities for ReviewControls. */
const styles = {
  segmented: `ling-review-controls-segmented box-border grid [grid-auto-columns:minmax(0,1fr)] [grid-auto-flow:column]
    gap-0.5 w-full min-w-0 h-7 p-0.5 rounded-md bg-accent data-[sizing=content]:flex
    [.ling-review-controls-measures_&]:w-max`,
  segment: `box-border inline-flex items-center justify-center gap-1 min-w-0 h-6 px-1 py-0 whitespace-nowrap
    [&[aria-checked='true']]:[background:var(--background)]
    [&[aria-checked='true']]:shadow-sm [&[aria-checked='true']]:text-foreground
    disabled:text-muted-foreground disabled:cursor-default
    focus-visible:[outline-offset:-2px] [.ling-review-controls-segmented[data-sizing='content']>&]:flex-auto`,
  lensFit: 'relative w-full min-w-0',
  measures: 'ling-review-controls-measures absolute top-0 left-0 invisible pointer-events-none [&>div]:w-max',
  hiddenCount: 'absolute w-px h-px overflow-hidden [clip-path:inset(50%)] whitespace-nowrap',
  segmentLabel: 'min-w-0 overflow-hidden text-ellipsis',
  count: 'flex-none text-muted-foreground text-xs tabular-nums',
  menuRow: 'flex items-center justify-between gap-4 min-w-30',
  trigger: `inline-flex flex-none items-center gap-1 h-7 pl-2 pr-1.5 py-0 whitespace-nowrap
    [&[aria-expanded='true']]:bg-accent`,
  switch: 'inline-flex flex-none items-center gap-1.5 h-7 px-1 py-0 text-muted-foreground whitespace-nowrap cursor-pointer',
  switchLabel: 'select-none',
  progress: 'inline-flex flex-none items-center gap-1.5 px-1 py-0 text-muted-foreground whitespace-nowrap tabular-nums',
  progressForm: 'inline-flex items-center data-[forge-progress=compact]:hidden',
  ring: 'flex-none w-3.5 h-3.5 [transform:rotate(-90deg)]',
  ringTrack: '[fill:none] [stroke-width:2px] [stroke:var(--input)]',
  ringFill: '[fill:none] [stroke-width:2px] [stroke:var(--color-green-500)]',
}

export default styles
