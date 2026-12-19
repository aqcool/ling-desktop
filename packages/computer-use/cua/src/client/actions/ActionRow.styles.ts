/** Tailwind utilities for ActionRow. */
const styles = {
  root: 'ling-action-row-root flex flex-col',
  separator: 'flex-none w-0.5 h-0.5 rounded-xs mx-2 my-0 [background:var(--muted-foreground)]',
  summary: `flex-auto min-w-0 overflow-hidden text-ellipsis whitespace-nowrap
    [font-size:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))]
    leading-normal data-[tone=error]:text-destructive
    data-[tone=stopped]:text-amber-500`,
  bodyWrap: 'flex flex-col',
  body: 'ml-1 mr-0 my-1',
  ioCard: `grid [grid-template-columns:max-content_minmax(0,1fr)] gap-x-3.5
    [border:1px_solid_var(--border)] rounded-lg
    [background:var(--muted)] text-[length:var(--dsh-code-font-size,var(--text-xs))] leading-normal font-mono font-normal`,
  ioSection: `grid [grid-column:1_/_-1] [grid-template-columns:subgrid] items-baseline px-4 py-3 max-h-[150px]
    overflow-y-auto [&::-webkit-scrollbar-thumb]:[border:2px_solid_transparent]
    [&::-webkit-scrollbar-thumb]:[background-clip:padding-box]
    [&::-webkit-scrollbar-thumb]:rounded-sm [&::-webkit-scrollbar-track]:mx-0
    [&::-webkit-scrollbar-track]:my-1.5`,
  ioLabel: 'sticky top-0 self-start text-muted-foreground',
  ioDivider: '[grid-column:1_/_-1] h-px [background:var(--border)]',
  ioText: 'min-w-0 whitespace-pre-wrap [word-break:break-word] text-muted-foreground data-[error]:text-destructive',
  inspectButton: `inline-flex self-start items-center gap-1 ml-1 mr-0 mt-1 mb-0.5 px-2 py-0.5  opacity-0
    [transition:opacity_100ms_ease] focus-visible:opacity-100
    [@media(hover:hover)]:[.ling-action-row-root:hover_&]:opacity-100 [@media(hover:none)]:opacity-100
    motion-reduce:transition-none`,
  visuallyHidden: 'absolute w-px h-px overflow-hidden [clip:rect(0_0_0_0)] whitespace-nowrap',
}

export default styles
