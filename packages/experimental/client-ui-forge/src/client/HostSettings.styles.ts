/** Tailwind utilities for HostSettings. */
const styles = {
  field: 'flex flex-col gap-1.5 px-0 py-3',
  head: 'flex items-center gap-2 pr-2',
  label: 'flex-1 min-w-0 text-sm font-medium leading-[1.5] text-foreground',
  iconButton: `inline-flex items-center justify-center flex-none w-6 h-6 p-0 text-muted-foreground
    disabled:opacity-40 disabled:cursor-default [&[aria-disabled='true']]:opacity-40
    [&[aria-disabled='true']]:cursor-default
    [@media(hover:hover)]:[&:hover:not(:disabled,[aria-disabled='true'])]:bg-accent
    [@media(hover:hover)]:[&:hover:not(:disabled,[aria-disabled='true'])]:text-muted-foreground`,
  hosts: 'm-0 p-0 [border:1px_solid_var(--border)] rounded-md [list-style:none]',
  host: `ling-host-settings-host pl-3 pr-2 py-2
    [.ling-host-settings-host+&]:[border-top:1px_solid_var(--border)]`,
  row: 'flex items-center gap-2.5 min-h-6',
  name: 'flex-1 min-w-0 wrap-anywhere text-sm leading-4.5 text-foreground',
  state: 'inline-flex flex-none items-center gap-1.5 text-sm leading-4.5 text-muted-foreground whitespace-nowrap',
  unsaved: `inline-flex flex-none items-center gap-1.5 text-sm leading-4.5 text-muted-foreground whitespace-nowrap
    text-muted-foreground`,
  command: `flex items-start gap-2 ml-0 mr-8.5 mt-1.5 mb-0.5 pl-2.5 pr-1 py-1 rounded-sm
    bg-muted`,
  commandText: `flex-1 min-w-0 px-0 py-[5px] [font-family:var(--font-mono)] text-xs leading-4.5
    text-foreground wrap-anywhere`,
  reason: 'ml-0 mr-8.5 mt-1 mb-0.5 text-xs leading-4.5 text-muted-foreground wrap-anywhere',
  addRow: 'flex gap-2 mt-0.5',
  input: `flex-1 min-w-0 h-8.5 px-3 py-0 [&::placeholder]:text-muted-foreground
    focus-visible:[border-color:var(--primary)]
    disabled:text-muted-foreground disabled:cursor-default
    [&[aria-invalid='true']]:[border-color:var(--destructive)]`,
  add: 'flex-none h-8.5 px-3.5 py-0',
  hint: 'm-0 text-xs leading-[1.5] text-muted-foreground',
  invalid: 'm-0 text-xs leading-[1.5] text-muted-foreground text-destructive',
}

export default styles
