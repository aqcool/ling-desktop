/** Tailwind utilities for slot-inspector. */
const styles = {
  root: 'flex flex-col box-border min-w-0 min-h-0 h-full text-foreground bg-background text-xs leading-4.5',
  toolbar: `flex flex-none items-center gap-1 box-border min-h-8 px-2 py-0.5
    [border-bottom:1px_solid_var(--border)]`,
  iconButton: `w-7 p-0 [&[aria-pressed='true']]:bg-accent
    [&[aria-pressed='true']]:text-primary`,
  status: 'min-w-0 ml-2 overflow-hidden text-muted-foreground text-xs leading-4 text-ellipsis whitespace-nowrap',
  workspace: 'flex flex-1 items-stretch min-w-0 min-h-0',
  treePane: 'flex flex-none flex-col min-w-0 min-h-0',
  scroller: 'flex-1 min-h-0 overflow-auto px-0 pt-1 pb-2',
  tree: 'min-w-max',
  row: `ling-slot-inspector-row flex box-border items-center gap-1 min-w-0 min-h-5.5 mx-1 my-0
    [padding:2px_8px_2px_calc(6px_+_var(--tree-depth)_*_14px)] rounded-sm outline-none
    cursor-default whitespace-nowrap hover:bg-accent
    [&[aria-selected='true']]:[background:color-mix(in_srgb,var(--primary)_14%,transparent)]
    focus-visible:[outline:3px_solid_var(--ring,var(--primary))]
    focus-visible:[outline-offset:-1px]`,
  name: `[.ling-slot-inspector-row[aria-selected='true']_&]:text-primary min-w-0
    overflow-hidden text-foreground text-ellipsis whitespace-nowrap [font-family:var(--font-mono)]`,
  disclosure: 'inline-flex flex-none items-center justify-center w-4 h-4.5 p-0',
  disclosureSpacer: 'w-4 flex-none',
  rowKind: `flex-none text-muted-foreground text-xs leading-4 font-medium
    [letter-spacing:0.02em]
    data-[kind=factory]:text-[color:var(--color-amber-500,var(--muted-foreground))]`,
  counts: 'inline-flex flex-none gap-[3px]',
  count: `inline-flex items-center gap-0.5 h-4 px-1 py-0 box-border [border:1px_solid_var(--border)]
    rounded-sm text-muted-foreground text-xs leading-3.5 font-medium tabular-nums`,
  countLabel: 'text-muted-foreground',
  meta: 'flex-none ml-auto text-muted-foreground text-xs leading-4',
  empty: 'px-3 py-2 text-muted-foreground',
  detailsPane: 'flex flex-1 min-w-0 min-h-0 overflow-hidden',
  details: 'flex flex-1 flex-col min-w-0 min-h-0',
  detailsEmpty: 'flex flex-1 flex-col justify-center gap-1.5 min-w-0 px-5 py-4 text-muted-foreground',
  detailsEmptyTitle: 'text-muted-foreground font-semibold',
  detailsHeader: 'flex flex-none items-center gap-2 min-w-0 px-3 py-[7px] [border-bottom:1px_solid_var(--border)]',
  typeBadge: `flex-none px-1.5 py-0 rounded-sm bg-accent text-muted-foreground text-xs
    leading-4 font-medium
    data-[type=factory]:text-[color:var(--color-amber-500,var(--muted-foreground))]`,
  detailsName: `min-w-0 overflow-hidden text-foreground [font-family:var(--font-mono)] text-xs leading-4.5
    text-ellipsis whitespace-nowrap`,
  detailsScroller: 'flex-1 min-h-0 overflow-auto px-0 pt-2 pb-3',
  detailSection: 'px-3 pt-1 pb-3',
  sectionTitle: 'flex items-center gap-2 min-w-0 mx-0 mt-0 mb-1.5 text-muted-foreground text-xs leading-4 font-semibold',
  countBadge: 'ml-auto text-muted-foreground text-xs font-normal',
  detailList: 'flex flex-col gap-0.5 m-0',
  detailRow: `grid [grid-template-columns:92px_minmax(0,1fr)] items-start gap-2 min-w-0
    [&_dt]:text-muted-foreground [&_dt]:text-xs [&_dt]:leading-4.5 [&_dd]:min-w-0
    [&_dd]:m-0 [&_dd]:wrap-anywhere [&_dd]:text-foreground [&_dd]:[font-family:var(--font-mono)]
    [&_dd]:text-xs [&_dd]:leading-4.5`,
  sectionEmpty: 'm-0 text-muted-foreground text-xs leading-4',
  occupants: 'flex flex-col gap-1 m-0 p-0 [list-style:none]',
  occupant: `flex flex-nowrap items-center gap-2 min-w-0 px-[7px] py-[3px] [border:1px_solid_var(--border)]
    [border-radius:var(--radius-sm,4px)] data-[active=false]:opacity-70`,
  occupantIdentity: `flex-auto min-w-0 overflow-hidden text-foreground [font-family:var(--font-mono)] text-xs
    leading-4 text-ellipsis whitespace-nowrap`,
  occupantMeta: `[flex:0_1_auto] min-w-0 overflow-hidden text-muted-foreground text-xs leading-[15px]
    text-ellipsis whitespace-nowrap`,
  activeBadge: `flex-none px-[5px] py-0 rounded-full  text-xs leading-[15px]
    text-green-500
    [background:color-mix(in_srgb,var(--color-green-500)_12%,transparent)]`,
  shadowedBadge: `flex-none px-[5px] py-0 rounded-full  text-xs leading-[15px]
    text-muted-foreground bg-accent`,
  occurrences: 'flex flex-col gap-0.5 m-0 p-0 [list-style:none]',
  occurrenceRow: 'flex items-center gap-0.5 min-w-0',
  occurrence: `grid flex-auto [grid-template-columns:12px_auto_minmax(0,1fr)_auto] items-center [gap:2px_8px] box-border
    w-auto min-w-0 px-1.5 py-1 text-left focus-visible:[outline-offset:-1px]`,
  occurrenceLocate: `inline-flex flex-none items-center justify-center w-5.5 h-5.5 p-0
    text-muted-foreground focus-visible:[outline-offset:-1px]`,
  occurrenceChevron: 'inline-flex items-center justify-center text-muted-foreground',
  occurrenceItem: 'flex flex-col gap-0.5 min-w-0',
  occurrenceIndex: 'text-muted-foreground text-xs leading-[15px] tabular-nums',
  selector: `min-w-0 overflow-hidden text-foreground [font-family:var(--font-mono)] text-xs leading-4
    text-ellipsis whitespace-nowrap`,
  occurrencePlugin: `[grid-column:3_/_-1] min-w-0 overflow-hidden text-muted-foreground text-xs
    leading-[15px] text-ellipsis whitespace-nowrap`,
  occurrenceDetails: `flex flex-col gap-1.5 min-w-0 mx-0 mt-0 mb-1 pl-2.5 pr-2 py-1.5
    [border-left:1px_solid_var(--border)]`,
  occurrenceEntry: `flex flex-col gap-1 min-w-0 p-1.5 [border:1px_solid_var(--border)]
    [border-radius:var(--radius-sm,4px)]`,
  entryTitle: 'm-0 text-muted-foreground text-xs leading-4 font-semibold',
  propDisclosure: 'min-w-0',
  propSummary: `cursor-pointer text-muted-foreground text-xs leading-4.5 font-semibold
    focus-visible:[outline:3px_solid_var(--ring,var(--primary))]
    focus-visible:outline-offset-1`,
  propTree: `min-w-0 mt-0.5 px-1.5 py-1 overflow-auto [border:1px_solid_var(--border)]
    rounded-sm [background:var(--background,transparent)]`,
  inspectorDocument: `[&_[data-slot-inspector-box]]:[--slot-inspector-color:var(--primary)]
    [&_[data-slot-inspector-box]]:[--slot-inspector-frame-width:1px]
    [&_[data-slot-inspector-box]]:[--slot-inspector-frame-style:solid]
    [&_[data-slot-inspector-box][data-slot-inspector-tone='1']]:[--slot-inspector-color:var(--color-green-500)]
    [&_[data-slot-inspector-box][data-slot-inspector-tone='2']]:[--slot-inspector-color:var(--color-amber-500)]
    [&_[data-slot-inspector-box][data-slot-inspector-tone='3']]:[--slot-inspector-color:var(--color-green-500)]
    [&_[data-slot-inspector-hover]]:[--slot-inspector-color:var(--primary)]
    [&_[data-slot-inspector-hover]]:[--slot-inspector-frame-width:1px]
    [&_[data-slot-inspector-hover]]:[--slot-inspector-frame-style:dashed]
    [&_[data-slot-inspector-selected]]:[--slot-inspector-color:var(--primary)]
    [&_[data-slot-inspector-selected]]:[--slot-inspector-frame-width:2px]
    [&_[data-slot-inspector-selected]]:[--slot-inspector-frame-style:solid]
    [&_[data-slot-inspector-flash]]:[--slot-inspector-color:var(--primary)]
    [&_[data-slot-inspector-flash]]:[--slot-inspector-frame-width:2px]
    [&_[data-slot-inspector-flash]]:[--slot-inspector-frame-style:solid]
    [&_[data-slot-inspector-kind='factory']]:[--slot-inspector-frame-style:dashed]
    [&_[data-slot-inspector-box]]:[anchor-name:var(--slot-inspector-anchor-name)]
    [&_[data-slot-inspector-hover]]:[anchor-name:var(--slot-inspector-anchor-name)]
    [&_[data-slot-inspector-selected]]:[anchor-name:var(--slot-inspector-anchor-name)]
    [&_[data-slot-inspector-flash]]:[anchor-name:var(--slot-inspector-anchor-name)]
    [&_[data-slot-inspector-box]::before]:content-[''] [&_[data-slot-inspector-box]::before]:fixed
    [&_[data-slot-inspector-box]::before]:[position-anchor:var(--slot-inspector-anchor-name)]
    [&_[data-slot-inspector-box]::before]:[left:anchor(left)]
    [&_[data-slot-inspector-box]::before]:[top:anchor(top)]
    [&_[data-slot-inspector-box]::before]:[width:anchor-size(width)]
    [&_[data-slot-inspector-box]::before]:[height:anchor-size(height)]
    [&_[data-slot-inspector-box]::before]:box-border
    [&_[data-slot-inspector-box]::before]:[border:var(--slot-inspector-frame-width)_var(--slot-inspector-frame-style)_var(--slot-inspector-color)]
    [&_[data-slot-inspector-box]::before]:pointer-events-none [&_[data-slot-inspector-box]::before]:z-2147483647
    [&_[data-slot-inspector-hover]::before]:content-[''] [&_[data-slot-inspector-hover]::before]:fixed
    [&_[data-slot-inspector-hover]::before]:[position-anchor:var(--slot-inspector-anchor-name)]
    [&_[data-slot-inspector-hover]::before]:[left:anchor(left)]
    [&_[data-slot-inspector-hover]::before]:[top:anchor(top)]
    [&_[data-slot-inspector-hover]::before]:[width:anchor-size(width)]
    [&_[data-slot-inspector-hover]::before]:[height:anchor-size(height)]
    [&_[data-slot-inspector-hover]::before]:box-border
    [&_[data-slot-inspector-hover]::before]:[border:var(--slot-inspector-frame-width)_var(--slot-inspector-frame-style)_var(--slot-inspector-color)]
    [&_[data-slot-inspector-hover]::before]:pointer-events-none
    [&_[data-slot-inspector-hover]::before]:z-2147483647 [&_[data-slot-inspector-selected]::before]:content-['']
    [&_[data-slot-inspector-selected]::before]:fixed
    [&_[data-slot-inspector-selected]::before]:[position-anchor:var(--slot-inspector-anchor-name)]
    [&_[data-slot-inspector-selected]::before]:[left:anchor(left)]
    [&_[data-slot-inspector-selected]::before]:[top:anchor(top)]
    [&_[data-slot-inspector-selected]::before]:[width:anchor-size(width)]
    [&_[data-slot-inspector-selected]::before]:[height:anchor-size(height)]
    [&_[data-slot-inspector-selected]::before]:box-border
    [&_[data-slot-inspector-selected]::before]:[border:var(--slot-inspector-frame-width)_var(--slot-inspector-frame-style)_var(--slot-inspector-color)]
    [&_[data-slot-inspector-selected]::before]:pointer-events-none
    [&_[data-slot-inspector-selected]::before]:z-2147483647 [&_[data-slot-inspector-flash]::before]:content-['']
    [&_[data-slot-inspector-flash]::before]:fixed
    [&_[data-slot-inspector-flash]::before]:[position-anchor:var(--slot-inspector-anchor-name)]
    [&_[data-slot-inspector-flash]::before]:[left:anchor(left)]
    [&_[data-slot-inspector-flash]::before]:[top:anchor(top)]
    [&_[data-slot-inspector-flash]::before]:[width:anchor-size(width)]
    [&_[data-slot-inspector-flash]::before]:[height:anchor-size(height)]
    [&_[data-slot-inspector-flash]::before]:box-border
    [&_[data-slot-inspector-flash]::before]:[border:var(--slot-inspector-frame-width)_var(--slot-inspector-frame-style)_var(--slot-inspector-color)]
    [&_[data-slot-inspector-flash]::before]:pointer-events-none
    [&_[data-slot-inspector-flash]::before]:z-2147483647
    [&_[data-slot-inspector-flash]::before]:animate-out [&_[data-slot-inspector-flash]::before]:fade-out [&_[data-slot-inspector-flash]::before]:duration-750
    [&_[data-slot-inspector-label]::after]:[content:attr(data-slot-inspector-label)]
    [&_[data-slot-inspector-label]::after]:fixed
    [&_[data-slot-inspector-label]::after]:[position-anchor:var(--slot-inspector-anchor-name)]
    [&_[data-slot-inspector-label]::after]:[left:anchor(left)]
    [&_[data-slot-inspector-label]::after]:[top:anchor(top)] [&_[data-slot-inspector-label]::after]:z-2147483646
    [&_[data-slot-inspector-label]::after]:box-border [&_[data-slot-inspector-label]::after]:max-w-[280px]
    [&_[data-slot-inspector-label]::after]:px-1 [&_[data-slot-inspector-label]::after]:py-0
    [&_[data-slot-inspector-label]::after]:overflow-hidden
    [&_[data-slot-inspector-label]::after]:[border-radius:var(--radius-sm)_var(--radius-sm)_0_0]
    [&_[data-slot-inspector-label]::after]:[background:var(--slot-inspector-color,var(--primary))]
    [&_[data-slot-inspector-label]::after]:text-white
    [&_[data-slot-inspector-label]::after]:[font-family:var(--font-mono)]
    [&_[data-slot-inspector-label]::after]:text-xs [&_[data-slot-inspector-label]::after]:leading-3.5
    [&_[data-slot-inspector-label]::after]:whitespace-nowrap [&_[data-slot-inspector-label]::after]:text-ellipsis
    [&_[data-slot-inspector-label]::after]:pointer-events-none
    [&[data-slot-inspector-picking]_body]:cursor-crosshair!
    [&[data-slot-inspector-picking]_body_*]:cursor-crosshair!
    [&[data-slot-inspector-picking]_[data-slot-inspector-panel]]:[cursor:revert]!
    [&[data-slot-inspector-picking]_[data-slot-inspector-panel]_*]:[cursor:revert]!
    motion-reduce:[&_[data-slot-inspector-flash]::before]:animate-none`,
}

export default styles
