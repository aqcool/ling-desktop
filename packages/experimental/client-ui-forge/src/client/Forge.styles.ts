/** Tailwind utilities for Forge. */
const styles = {
  cards: `flex flex-col gap-1 min-w-0 text-foreground [font-size:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))]
    leading-5`,
  list: 'flex flex-col gap-1 m-0 p-0 [list-style:none]',
  change: `ling-forge-change min-w-0 rounded-sm
    [--forge-card-surface:var(--muted)] [background:var(--forge-card-surface)]`,
  changeHead: 'ling-forge-change-head [.ling-forge-change_&]:min-h-9 [.ling-forge-change_&>[data-row-part="body"]]:h-9',
  status: 'text-xs tabular-nums',
  number: 'whitespace-nowrap',
  end: `[.ling-forge-change_.ling-forge-change-head>&]:justify-center
    [.ling-forge-change_.ling-forge-change-head>&]:w-4`,
  expand: `inline-flex flex-none items-center justify-center w-6 h-6 [margin:-4px] p-0
    text-muted-foreground focus-visible:[outline-offset:-2px]`,
  rowButton: `focus-visible:[outline:3px_solid_var(--ring,var(--primary))]
    focus-visible:outline-offset-1 cursor-pointer [&[aria-expanded='true']]:bg-accent`,
  glyph: 'inline-flex flex-none',
  tinted: `text-muted-foreground
    data-[tone=open]:text-green-500
    data-[tone=blocked]:text-amber-500
    data-[tone=merged]:text-green-500 data-[tone=closed]:text-destructive`,
  checksMark: `data-[checks=failure]:[fill:var(--destructive)]
    data-[checks=pending]:[fill:var(--color-amber-500)]
    data-[checks=success]:[fill:var(--color-green-500)]`,
  chevron: 'flex-none text-muted-foreground [transition:transform_120ms_ease]',
  chevronOpen: '[transform:rotate(180deg)]',
  ellipsis: 'min-w-0 overflow-hidden text-ellipsis whitespace-nowrap',
  diff: 'inline-flex gap-2 [font-feature-settings:"case"] tabular-nums',
  added: 'text-green-500',
  deleted: 'text-destructive',
  notice: `flex flex-wrap items-center justify-between [gap:4px_8px] pl-7.5 pr-2 pt-0 pb-2 text-muted-foreground
    text-xs leading-4.5 [&>span]:[flex:1_1_10em] [&>span]:min-w-0 [&>button]:flex-none [&>button]:ms-auto
    [&>button]:whitespace-nowrap`,
  rows: `[--forge-row-lead:24px] [--forge-row-end:12px] relative grid [grid-template-columns:minmax(0,1fr)] pl-5.5 pr-2
    pt-0 pb-1`,
  row: `grid
    [grid-template-columns:calc(var(--forge-row-lead)_-_8px)_minmax(0,1fr)_auto_calc(var(--forge-row-end)_-_8px)]
    items-center gap-x-2 box-border w-full min-h-7 m-0 px-2 py-0 text-left disabled:cursor-default`,
  rowIcon: 'inline-flex [grid-column:1] justify-center text-muted-foreground',
  rowChevron: '[grid-column:4] text-muted-foreground',
  rowValue: `inline-flex [grid-column:2] items-center gap-1.5 min-w-0 data-[tone=error]:text-destructive
    data-[tone=success]:text-green-500
    data-[tone=merged]:text-green-500 data-[tone=closed]:text-muted-foreground`,
  rowTrailing: `inline-flex [grid-column:3] items-center gap-1 text-muted-foreground text-xs
    tabular-nums`,
  checksList: 'min-w-[280px]',
  checkItem: 'flex items-center gap-3 w-full min-w-0',
  checkTime: 'flex-none ml-auto text-muted-foreground text-xs',
  checkGlyph: 'inline-flex flex-none text-muted-foreground',
  pass: 'text-green-500',
  fail: 'text-destructive',
  running: 'text-amber-500',
  footer: 'flex items-center gap-2 pl-6.5 pr-2 pt-1 pb-2',
  primaryAction: 'ling-forge-primary-action h-8 px-3.5 py-0',
  mergeAction: `ling-forge-merge-action [.ling-forge-primary-action&]:gap-1.5 [.ling-forge-primary-action&]:pl-3.5
    [.ling-forge-primary-action&]:pr-2.5 [.ling-forge-primary-action&]:py-0
    [.ling-forge-primary-action&]:[background:color-mix(in_srgb,var(--primary)_92%,var(--foreground))]
    [.ling-forge-primary-action&]:text-primary-foreground
    [@media(hover:hover)]:[.ling-forge-primary-action&:hover:not(:disabled)]:[background:color-mix(in_srgb,var(--primary)_85%,var(--foreground))]`,
  autoMergeAction: `[.ling-forge-primary-action&]:gap-1.5 [.ling-forge-primary-action&]:pl-3 [.ling-forge-primary-action&]:pr-2.5
    [.ling-forge-primary-action&]:py-0
    [&[data-forge-auto-merge='on']>svg:first-child]:text-primary`,
  unavailable: `[.ling-forge-primary-action.ling-forge-merge-action&]:[background:color-mix(in_srgb,var(--primary)_92%,var(--foreground))]
    [.ling-forge-primary-action.ling-forge-merge-action&]:opacity-40
    [.ling-forge-primary-action.ling-forge-merge-action&]:cursor-not-allowed
    [@media(hover:hover)]:[.ling-forge-primary-action.ling-forge-merge-action&:hover:not(:disabled)]:[background:color-mix(in_srgb,var(--primary)_92%,var(--foreground))]`,
  mergeCaret: 'flex-none [transform:rotate(90deg)] [transition:transform_120ms_ease]',
  mergeCaretOpen: '[transform:rotate(-90deg)]',
  method: 'flex flex-col gap-0.5 min-w-0',
  methodNote: 'text-muted-foreground text-xs',
  titleIcon: 'inline-flex flex-none text-muted-foreground',
  titleText: 'min-w-0 overflow-hidden text-ellipsis whitespace-nowrap',
  count: 'text-muted-foreground text-xs font-normal font-sans tabular-nums',
  envName: `block overflow-hidden text-ellipsis whitespace-nowrap
    focus-visible:[outline:3px_solid_var(--ring,var(--primary))]
    focus-visible:outline-offset-1
    [.ling-forge-env-row[data-missing]_&]:text-amber-500
    [.ling-forge-env-row[data-failed]_&]:text-amber-500`,
  envNote: `max-w-30 overflow-hidden text-xs font-normal font-sans text-ellipsis whitespace-nowrap
    [.ling-forge-env-row[data-missing]_&]:text-amber-500`,
  statusTitle: 'text-amber-500',
  signinCommand: '[font-family:var(--font-mono)]',
  reason: `inline-flex flex-none items-center justify-center w-6 h-6 [margin:-4px] p-0
    text-muted-foreground focus-visible:[outline-offset:-2px]
    [&[aria-describedby]]:text-foreground`,
  threads: 'inline-flex items-center gap-[3px] text-muted-foreground',
  visuallyHidden: 'absolute w-px h-px overflow-hidden [clip-path:inset(50%)] whitespace-nowrap',
  envRow: 'ling-forge-env-row',
}

export default styles
