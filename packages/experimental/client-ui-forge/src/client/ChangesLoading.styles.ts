/** Tailwind utilities for ChangesLoading. */
const styles = {
  status: `flex items-center min-h-5 mx-0 mt-0 mb-2.5 px-1 py-0 text-muted-foreground
    [font-size:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))] leading-5`,
  fill: 'rounded-sm bg-accent',
  file: `ling-changes-loading-file overflow-clip [border:1px_solid_var(--border)]
    rounded-lg [background:var(--forge-changes-bg)] [.ling-changes-loading-file+&]:mt-3
    [@container_forge-changes_(max-width:380px)]:[.ling-changes-loading-file+&]:mt-2`,
  header: `flex items-center gap-2 box-border min-h-9 pl-3 pr-2.5 py-0
    [border-bottom:1px_solid_var(--input)]
    [background:linear-gradient(var(--accent),var(--accent)),var(--forge-changes-bg)]
    [.ling-changes-loading-folded_&]:[border-bottom:0]`,
  icon: 'flex-none w-3.5 h-3.5',
  box: 'flex-none w-3.5 h-3.5',
  path: 'h-2.5',
  counts: 'flex-none w-13 h-2.5 ml-auto',
  lines: 'grid px-0 py-[5px]',
  split: '[grid-template-columns:1fr_1fr]',
  column: `ling-changes-loading-column
    [.ling-changes-loading-column+&]:[border-left:1px_solid_var(--input)]`,
  line: 'flex items-center gap-3 h-4.5 px-3 py-0',
  number: 'flex-none w-5 h-2',
  code: 'h-2',
  folded: 'ling-changes-loading-folded',
}

export default styles
