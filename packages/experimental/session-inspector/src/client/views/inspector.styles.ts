/** Tailwind utilities for inspector. */
const styles = {
  root: `
    flex [flex:1_1_0] flex-col min-h-0 min-w-0
    overflow-hidden text-foreground text-xs h-full`,
  toolbar: `flex flex-none items-center gap-2 px-2 py-1.5 [border-bottom:1px_solid_var(--border)]
    [&_span:first-child]:flex-1 [&_button]:border-none [&_button]:bg-transparent [&_button]:text-inherit
    [&_button]:[font:inherit] [&_button]:cursor-pointer
    [&_button:disabled]:text-muted-foreground [&_button:disabled]:cursor-default`,
  record: `[.ling-inspector-context-row_&]:text-muted-foreground
    [.ling-inspector-sticky.ling-inspector-selected_&]:text-primary p-0
    text-left`,
  preview: 'p-0 text-left block w-full overflow-hidden text-ellipsis',
  disclosure: 'w-4 p-0',
  scroller: 'flex-1 min-h-0 overflow-auto [overflow-anchor:none]',
  table: `ling-inspector-table w-full min-w-[660px] table-fixed border-collapse [font-family:monospace] [&_th]:sticky
    [&_th]:top-0 [&_th]:z-10 [&_th]:bg-muted [&_th]:text-left
    [&_th]:box-border [&_th]:h-7.5 [&_th]:px-2 [&_th]:py-1
    [&_th]:[border-bottom:1px_solid_var(--border)] [&_th]:whitespace-nowrap [&_th]:overflow-hidden
    [&_th]:text-ellipsis [&_td]:box-border [&_td]:h-7.5 [&_td]:px-2 [&_td]:py-1
    [&_td]:[border-bottom:1px_solid_var(--border)] [&_td]:whitespace-nowrap [&_td]:overflow-hidden
    [&_td]:text-ellipsis [@media(hover:hover)]:[&_tr:hover]:bg-accent motion-reduce:[&_tr]:animate-none`,
  idColumn: 'w-16',
  typeColumn: 'w-[190px]',
  typeHeader: 'flex items-center gap-1.5',
  typeFilterButton: `inline-flex p-0.5 [&[aria-pressed='true']]:text-primary
    [&[aria-pressed='true']]:bg-accent hover:text-primary`,
  typeFilterHelp: 'mx-0 my-1.5 text-muted-foreground',
  typeFilterActions: `flex justify-end gap-2 mt-2 [&_button]:[border:1px_solid_var(--border)] [&_button]:rounded-sm
    [&_button]:px-1.5 [&_button]:py-[3px] [&_button]:bg-transparent [&_button]:text-inherit
    [&_button]:[font:inherit] [&_button]:cursor-pointer`,
  locationColumn: 'w-[65px]',
  timeColumn: 'w-25',
  selected: 'ling-inspector-selected bg-accent',
  sticky: `ling-inspector-sticky sticky [.ling-inspector-table_&]:bg-muted
    [@media(hover:hover)]:[.ling-inspector-table_&:hover]:bg-muted`,
  identity: 'text-muted-foreground',
  identityText: 'block overflow-hidden text-ellipsis',
  details: `flex [flex:0_0_40%] flex-col min-h-0 max-h-[80%] overflow-hidden [&_pre]:flex-1 [&_pre]:min-h-0 [&_pre]:m-0
    [&_pre]:p-2 [&_pre]:[font-size:inherit] [&_pre]:overflow-auto [&_pre]:whitespace-pre-wrap [&_pre]:wrap-anywhere`,
  detailsResize: `flex-none h-[5px] cursor-row-resize touch-none select-none [background:var(--border)]
    active:[background:var(--primary)]
    focus-visible:[background:var(--primary)]
    hover:[background:var(--primary)]`,
  modeSelector: 'px-1 py-0.5',
  modeControls: 'inline-flex items-center gap-1.5 align-middle',
  pickButton: `inline-flex items-center justify-center p-[3px] [&[aria-pressed='true']]:bg-accent
    [&[aria-pressed='true']]:text-primary
    hover:text-primary`,
  pickNotice: 'flex-none px-2 py-1 text-muted-foreground [border-bottom:1px_solid_var(--border)]',
  chatPick: `fixed z-1201 pointer-events-none
    [background:color-mix(in_srgb,var(--primary)_15%,transparent)]
    [outline:1px_solid_var(--primary)] rounded-sm`,
  chatPickMask: 'fixed z-1200 pointer-events-auto bg-transparent cursor-crosshair touch-none',
  chatReveal: `fixed z-1200 pointer-events-none rounded-sm [background:var(--sidebar-accent)]
    [outline:1px_solid_var(--primary)]`,
  objectDetails: 'flex-1 min-h-0 overflow-auto p-2',
  objectTree: `m-0 ps-4 [list-style:none] [font-family:monospace] [&_ul]:m-0 [&_ul]:ps-4 [&_ul]:[list-style:none]
    [&_ul]:[font-family:monospace] [&_li]:px-0 [&_li]:py-0.5 [&_li]:wrap-anywhere [&_li]:whitespace-pre-wrap
    [&_[data-slot=collapsible-trigger]]:cursor-pointer`,
  objectField: 'text-foreground',
  objectValue: 'text-muted-foreground',
  objectMuted: 'text-muted-foreground',
  objectReference: 'p-0 text-primary text-left hover:underline',
  objectBreadcrumbs: `[&_button]:border-none [&_button]:bg-transparent [&_button]:p-0
    [&_button]:text-primary [&_button]:cursor-pointer
    [&_button]:[font:inherit] [&_button]:text-left sticky [top:-8px] z-1 [margin:-8px_-8px_8px] px-2 py-1.5
    overflow-auto bg-muted
    [border-bottom:1px_solid_var(--border)] [&_ol]:flex [&_ol]:items-center [&_ol]:gap-1.5
    [&_ol]:[list-style:none] [&_ol]:m-0 [&_ol]:p-0 [&_li]:flex [&_li]:items-center [&_li]:gap-1.5 [&_li]:flex-none
    [&_button]:max-w-[180px] [&_button]:overflow-hidden [&_button]:text-ellipsis [&_button]:whitespace-nowrap
    [&_button:disabled]:text-foreground [&_button:disabled]:cursor-default`,
  empty: 'p-3 text-muted-foreground',
  contextRow: 'ling-inspector-context-row',
}

export default styles
