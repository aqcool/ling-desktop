/** Tailwind utilities for ThreadList. */
const styles = {
  scrim: `hidden [@container(max-width:1039px)]:absolute [@container(max-width:1039px)]:z-3
    [@container(max-width:1039px)]:inset-0 [@container(max-width:1039px)]:block
    [@container(max-width:1039px)]:[background:rgb(0_0_0_/_50%)] [@container(max-width:759px)]:hidden`,
  pane: `flex flex-none flex-col box-border w-[320px] min-h-0
    [border-inline-start:1px_solid_var(--input)]
    [background:var(--forge-changes-bg,var(--background))] text-foreground text-sm font-normal font-sans
    [font-family:Inter,var(--font-sans)] focus:outline-none [@container(max-width:1039px)]:absolute
    [@container(max-width:1039px)]:z-3 [@container(max-width:1039px)]:[inset-block:0]
    [@container(max-width:1039px)]:[inset-inline-end:0]
    [@container(max-width:1039px)]:[width:min(340px,calc(100%_-_40px))]
    [@container(max-width:1039px)]:shadow-md [@container(max-width:759px)]:w-full
    [@container(max-width:759px)]:[border-inline-start:0] [@container(max-width:759px)]:shadow-none`,
  header: 'flex items-center gap-1.5 min-h-10 pl-3 pr-1.5 py-0 [@container(max-width:759px)]:ps-1.5',
  title: 'font-medium [@container(max-width:759px)]:hidden',
  back: 'hidden items-center gap-0.5 h-7 pl-1 pr-2 py-0 [@container(max-width:759px)]:inline-flex',
  total: `px-1.5 py-0 rounded-sm [background:var(--card)] text-muted-foreground
    text-xs leading-4.5 [@container(max-width:759px)]:hidden`,
  spacer: 'flex-1',
  close: 'inline-flex items-center justify-center w-7 h-7 p-0 [@container(max-width:759px)]:hidden',
  filters: 'px-3 pt-0 pb-2.5 [border-bottom:1px_solid_var(--input)]',
  rows: 'flex-1 min-h-0 overflow-y-auto px-1.5 py-1',
  group: 'ling-thread-list-group [.ling-thread-list-group+&]:mt-1.5',
  path: 'm-0 px-1.5 pt-2 pb-1 [font:inherit] text-xs font-medium',
  item: 'flex gap-2 box-border w-full px-1.5 py-2 text-start focus-visible:[outline-offset:-1px]',
  itemMain: 'flex flex-1 flex-col gap-0.5 min-w-0',
  meta: 'text-muted-foreground text-xs',
  excerpt: '[display:-webkit-box] overflow-hidden [-webkit-box-orient:vertical] [-webkit-line-clamp:2] wrap-anywhere',
  tags: 'flex flex-wrap gap-1 empty:hidden',
  note: 'px-3 py-6 text-muted-foreground text-center',
  footer: 'px-3 py-2.5 [border-top:1px_solid_var(--input)] text-muted-foreground text-xs',
  link: 'inline-flex items-center gap-0.5 p-0 text-primary hover:underline',
}

export default styles
