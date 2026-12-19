/** Tailwind utilities for WorktreeProgress. */
const styles = {
  dock: `box-border
    [width:calc(100%_-_var(--dsh-composer-side-clearance)_-_var(--dsh-composer-side-clearance)_-_var(--dsh-composer-dock-inset)_-_var(--dsh-composer-dock-inset)_-_var(--dsh-composer-dock-inset)_-_var(--dsh-composer-dock-inset))]
    mx-auto my-0`,
  card: `relative isolate box-border flex flex-col gap-1.5 w-full
    [max-width:calc(var(--dsh-composer-card-max-width)_-_4_*_var(--dsh-composer-dock-inset))] mx-auto my-0 pl-3
    pr-2 pt-2.5 pb-1.5 border-0 
    rounded-md shadow-md text-foreground text-sm leading-5
    
    [&::before]:absolute [&::before]:[z-index:-1]
    [&::before]:inset-0 [&::before]:[border-radius:inherit] [&::before]:[background:var(--popover)]
    [&::before]:[backdrop-filter:none] [&::before]:content-['']
    [&::before]:pointer-events-none`,
  header: 'flex items-center gap-2 min-w-0 pr-1',
  glyph: 'flex-none text-muted-foreground',
  warning: 'flex-none text-amber-500',
  title: 'flex-none font-medium',
  branch: `min-w-0 overflow-hidden text-muted-foreground [font-family:var(--font-mono)]
    text-xs text-ellipsis whitespace-nowrap`,
  code: `min-w-0 overflow-hidden text-muted-foreground [font-family:var(--font-mono)]
    text-xs text-ellipsis whitespace-nowrap`,
  steps: 'flex flex-col gap-0.5 m-0 pl-5.5 pr-0 py-0 [list-style:none]',
  step: `flex items-center gap-2 min-h-6 text-muted-foreground data-[state=running]:text-foreground
    data-[state=failed]:text-destructive [&_svg]:flex-none`,
  done: 'text-green-500',
  failed: 'text-destructive',
  waiting: `flex-none box-border w-3.5 h-3.5 [border:1.5px_solid_var(--muted-foreground)] rounded-full
    `,
  details: `grid [grid-template-columns:auto_minmax(0,1fr)] [gap:2px_12px] ml-5.5 mr-0 mt-0.5 mb-0 text-muted-foreground
    text-xs leading-4.5 [&_dt]:text-muted-foreground [&_dd]:m-0`,
  message: 'max-h-30 overflow-y-auto wrap-anywhere whitespace-pre-wrap',
  footer: 'flex items-center justify-between gap-2 min-h-7',
  disclosure: 'inline-flex items-center gap-1 h-7 px-1.5 py-0 text-muted-foreground',
  chevron: 'flex-none [transition:transform_120ms_ease]',
  chevronOpen: 'flex-none [transition:transform_120ms_ease] [transform:rotate(90deg)]',
  actions: 'inline-flex flex-wrap justify-end gap-1 ml-auto',
  note: 'ml-5.5 mr-0 my-0 text-muted-foreground text-xs leading-4.5',
  error: 'ml-5.5 mr-0 my-0 text-muted-foreground text-xs leading-4.5 text-destructive wrap-anywhere',
}

export default styles
