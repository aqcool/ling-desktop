/** Tailwind utilities for CordisPanel. */
const styles = {
  layer: 'ling-cordis-panel-layer relative flex-none flex items-center w-full h-10.5 mx-0 mt-2 mb-0',
  footerButtons: 'flex items-center w-full [.ling-cordis-panel-rail_&]:flex-col [.ling-cordis-panel-rail_&]:gap-0.5',
  badge: `inline-flex items-center gap-2 [width:calc(100%_+_4px)] h-10.5 [margin:0_-2px] pl-2 pr-2.5 py-0
    [font-family:inherit] overflow-hidden data-[active]:bg-accent [.ling-cordis-panel-rail_&]:justify-center
    [.ling-cordis-panel-rail_&]:gap-0 [.ling-cordis-panel-rail_&]:w-9 [.ling-cordis-panel-rail_&]:h-9
    [.ling-cordis-panel-rail_&]:p-0 `,
  badgeLabel: 'min-w-0 overflow-hidden text-ellipsis whitespace-nowrap',
  badgeCount: 'flex-none ml-auto text-muted-foreground text-xs leading-4 tabular-nums',
  rail: `ling-cordis-panel-rail [.ling-cordis-panel-layer&]:w-9 [.ling-cordis-panel-layer&]:h-9
    [.ling-cordis-panel-layer&]:m-0`,
  panel: `fixed isolate z-30 flex flex-col w-[420px] [max-width:calc(100vw_-_24px)] max-h-[60vh] overflow-hidden border-0
    rounded-lg  shadow-lg
    
    [&::before]:absolute [&::before]:[z-index:-1]
    [&::before]:inset-0 [&::before]:[border-radius:inherit] [&::before]:[background:var(--popover)]
    [&::before]:[backdrop-filter:none] [&::before]:content-['']
    [&::before]:pointer-events-none`,
  header: 'flex-none flex items-center justify-between min-h-11 px-3 py-2.5 box-border',
  body: 'flex-1 min-h-0 overflow-y-auto px-3 pt-0 pb-3',
  title: 'text-sm font-medium leading-5 text-foreground',
  note: 'mx-0 my-1 text-xs leading-4.5 text-muted-foreground',
  readError: 'mx-0 my-1 text-xs leading-4.5 text-muted-foreground text-destructive',
  group: `mx-0 my-2 text-xs font-medium leading-4 text-muted-foreground uppercase
    [letter-spacing:0.04em]`,
  rows: 'flex flex-col gap-2 m-0 p-0 [list-style:none]',
  row: `flex flex-col gap-2 px-3 pt-3.5 pb-2.5 [border:1px_solid_var(--border)] rounded-lg
    data-[cordis-awaiting]:[border-color:var(--primary)]`,
  rowHead: 'flex items-center gap-2',
  rowId: `flex-none text-muted-foreground [font-family:var(--dsh-font-mono,monospace)] text-xs
    leading-5`,
  rowName: `flex-1 min-w-0 overflow-hidden text-sm font-medium leading-5 text-foreground text-ellipsis
    whitespace-nowrap`,
  rowStatus: `flex-none inline-flex items-center gap-1 h-5 text-xs leading-5
    text-muted-foreground`,
  rowDetail: 'flex items-center gap-2 min-h-7',
  versionPicker: `flex items-center gap-2 text-muted-foreground text-xs leading-4.5
    [&_select]:min-w-0 [&_select]:flex-1 [&_select]:h-6.5 [&_select]:px-2 [&_select]:py-0
    [&_select]:[border:1px_solid_var(--input)] [&_select]:rounded-md [&_select]:bg-transparent
    [&_select]:text-muted-foreground [&_select]:[font:inherit]`,
  rowPurpose: `flex-1 min-w-0 overflow-hidden text-xs leading-4.5 text-muted-foreground
    text-ellipsis whitespace-nowrap`,
  rowError: 'text-xs leading-4.5 text-destructive',
  rowActions: 'flex-none flex items-center gap-2.5',
  transition: 'flex items-center gap-2 min-w-0 text-muted-foreground text-xs leading-4.5',
  transitionActions: `flex gap-1.5 ml-auto [&_button]:px-2 [&_button]:py-0.5
    [&_button]:[border:1px_solid_var(--input)] [&_button]:rounded-full
    [&_button]:bg-transparent [&_button]:text-muted-foreground
    [&_button]:[font:inherit] [&_button]:cursor-pointer
    [@media(hover:hover)]:[&_button:hover:not(:disabled)]:bg-accent [&_button:disabled]:opacity-40
    [&_button:disabled]:cursor-default`,
  activeVersion: 'text-muted-foreground text-xs leading-4',
  actionButton: `inline-flex items-center justify-center w-7 h-7 p-0 
    text-muted-foreground disabled:opacity-40 disabled:cursor-default`,
  doubleCheck: `relative inline-block w-[17px] h-3.5 [&_svg]:absolute [&_svg]:top-px [&_svg:first-child]:left-0
    [&_svg:first-child]:opacity-70 [&_svg:last-child]:left-[5px]`,
}

export default styles
