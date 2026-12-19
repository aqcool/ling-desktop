/** Tailwind utilities for ShareDialog. */
const styles = {
  modal: '[width:min(520px,100%)] max-h-full',
  form: `flex flex-col gap-3.5 w-full min-h-0 max-h-full overflow-y-auto
    
    `,
  panel: 'flex flex-col w-full min-h-0 max-h-full',
  sessionTitle: 'max-w-[280px] overflow-hidden text-ellipsis whitespace-nowrap text-muted-foreground text-xs',
  panelHeader: 'flex items-center gap-1.5 px-4 pt-3.5 pb-2.5',
  panelTitleBlock: 'flex flex-col min-w-0',
  panelTitle: 'm-0 text-base font-semibold',
  headerGap: 'flex-1',
  iconAction: 'inline-flex items-center justify-center p-1',
  textAction: 'inline-flex items-center justify-center p-1',
  body: `flex flex-col gap-3 px-4 pt-0 pb-1 overflow-y-auto 
    `,
  panelFooter: 'flex justify-end gap-2 px-4 pt-3 pb-4',
  row: 'flex items-center justify-between gap-3 text-sm',
  rowLabel: 'text-foreground shrink-0 whitespace-nowrap',
  hint: 'm-0 text-muted-foreground text-xs',
  warning: 'm-0 text-foreground text-xs',
  identityName: 'text-foreground',
  description: 'm-0 text-muted-foreground',
  diagnostics: 'flex flex-col gap-1.5 text-muted-foreground text-xs [&_summary]:cursor-pointer',
  outgoing: '[&_summary]:cursor-pointer flex flex-col gap-2 pt-3 [border-top:1px_solid_var(--border)]',
  field: 'flex flex-col gap-1.5',
  accountRow: 'flex items-center gap-1.5 min-h-6',
  identityAvatar: 'w-5 h-5 rounded-full  object-cover',
  relayInput: 'flex-1 min-w-0 [&_input]:[font-family:var(--font-mono)]',
  label: 'text-xs text-muted-foreground',
  capabilities: `flex flex-col gap-2 m-0 px-2.5 pt-2 pb-2.5 [border:1px_solid_var(--border)] rounded-md
    [&_legend]:px-1 [&_legend]:py-0`,
  permissions: 'flex flex-col gap-3.5',
  permissionSections: 'flex flex-col gap-4',
  permissionBlock: `ling-share-dialog-permission-block flex flex-col gap-1.5 [.ling-share-dialog-permission-block+&]:pt-3.5
    [.ling-share-dialog-permission-block+&]:[border-top:1px_solid_var(--border)]`,
  methodItem: 'flex flex-col gap-0.5',
  methodDescription: `[display:-webkit-box] ml-6 mr-0 mt-0 mb-1 overflow-hidden text-muted-foreground text-xs leading-[1.35]
    [-webkit-box-orient:vertical] [-webkit-line-clamp:2] empty:hidden`,
  capabilityList: 'flex flex-col gap-2 max-h-[260px] overflow-y-auto pr-1',
  capabilityPlugin: 'flex flex-col gap-1',
  methodList: 'flex flex-col gap-0.5 max-h-[180px] overflow-y-auto pl-2',
  linkRow: 'flex gap-2 items-center',
  link: 'min-w-0 flex-1 text-primary wrap-anywhere',
  error: 'text-destructive text-xs',
  testing: 'text-muted-foreground text-xs',
  testOk: 'text-green-500 text-xs',
  testWarn: 'text-amber-500 text-xs',
  testFail: 'text-destructive text-xs',
  requests: 'flex flex-col gap-2 pt-3 [border-top:1px_solid_var(--border)]',
  noRequests: 'm-0 text-muted-foreground text-xs',
  outgoingList: 'flex flex-col gap-2 m-0 p-0 [list-style:none]',
  outgoingItem: `flex flex-col gap-1 p-2.5 [border:1px_solid_var(--border)] rounded-md text-xs
    [&_time]:text-muted-foreground`,
  outgoingTop: 'flex justify-between gap-2 min-w-0 [&_strong]:min-w-0 [&_strong]:wrap-anywhere',
  managerRow: `grid [grid-template-columns:minmax(0,1fr)_fit-content(50%)] items-center gap-2 min-w-0 [&_strong]:min-w-0
    [&_strong]:overflow-hidden [&_strong]:text-ellipsis [&_strong]:whitespace-nowrap`,
  managerActions: `flex [grid-column:1_/_-1] flex-wrap justify-end gap-1 [&>[role="alert"]]:[order:1]
    [&>[role="alert"]]:basis-full`,
  outgoingToggle: 'flex items-center gap-1.5 cursor-pointer',
  online: `flex-none text-muted-foreground [&::before]:inline-block [&::before]:w-1.5 [&::before]:h-1.5
    [&::before]:mr-[5px] [&::before]:rounded-full 
    [&::before]:[background:var(--muted-foreground)] [&::before]:content-['']
    [&::before]:[background:var(--color-green-500)]`,
  offline: `flex-none text-muted-foreground [&::before]:inline-block [&::before]:w-1.5 [&::before]:h-1.5
    [&::before]:mr-[5px] [&::before]:rounded-full 
    [&::before]:[background:var(--muted-foreground)] [&::before]:content-['']`,
  outgoingLink: 'text-primary wrap-anywhere',
  outgoingActions: 'flex flex-wrap gap-1.5 mt-1',
  subjectRow: 'flex gap-2 items-center',
  subjectList: 'flex flex-wrap gap-1.5',
  subjectChip: `h-6 px-2.5 py-0 [border:1px_solid_var(--border)] rounded-lg 
    bg-popover text-foreground [font:inherit] text-xs cursor-pointer`,
  requestList: 'flex flex-col gap-2 m-0 p-0 [list-style:none]',
  requestItem: `grid [grid-template-columns:1fr_auto] [gap:2px_12px] px-2.5 py-2
    [border:1px_solid_var(--border)] rounded-md text-xs [&_time]:[grid-column:1_/_-1]
    [&_time]:text-muted-foreground`,
}

export default styles
