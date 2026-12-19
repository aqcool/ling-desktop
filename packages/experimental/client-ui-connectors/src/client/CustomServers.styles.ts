/** Tailwind utilities for CustomServers. */
const styles = {
  section: 'flex flex-col gap-3 mt-6',
  page: 'flex flex-col gap-3',
  heading: 'm-0 text-sm font-medium leading-5 text-muted-foreground',
  notice: 'flex items-center gap-2 m-0 text-sm leading-4.5 text-muted-foreground wrap-anywhere',
  noticeAction: 'flex-none',
  empty: 'm-0 text-sm leading-4.5 text-muted-foreground',
  addServer: 'h-8 px-3 py-0',
  list: 'flex flex-col gap-0.5 m-0 p-0 [list-style:none]',
  server: 'flex flex-wrap items-center [gap:8px_14px] [margin:0_-8px] p-2',
  icon: `inline-flex flex-none items-center justify-center w-12 h-12 [border:1px_solid_var(--input)]
    rounded-lg`,
  main: 'flex [flex:1_1_160px] flex-col gap-0.5 min-w-0',
  name: 'text-sm font-medium leading-5 wrap-anywhere',
  summary: `text-sm leading-4.5 overflow-hidden text-muted-foreground text-ellipsis
    whitespace-nowrap`,
  reason: 'text-sm leading-4.5 text-destructive wrap-anywhere',
  probe: `overflow-hidden text-xs leading-4.5 text-muted-foreground text-ellipsis
    whitespace-nowrap`,
  failure: 'm-0 text-xs leading-4.5 text-destructive wrap-anywhere',
  actions: 'inline-flex flex-none items-center gap-2 ms-auto',
  detail: 'flex flex-col gap-4 max-w-[640px]',
  detailTitle: 'm-0 text-base font-medium leading-6',
  footer: `[container:custom-server-footer_/_inline-size] flex items-center gap-3 pt-3
    [border-top:1px_solid_var(--input)]`,
  footerEnd: 'inline-flex items-center gap-2 min-w-0 ml-auto',
  footerAction: 'flex-none',
  footerShortLabel: 'hidden [@container_custom-server-footer_(width_<_600px)]:inline',
  footerLabel: '[@container_custom-server-footer_(width_<_600px)]:hidden',
  iconAction: '[@container_custom-server-footer_(width_<_600px)]:w-9 [@container_custom-server-footer_(width_<_600px)]:px-0',
  danger: `text-destructive
    [--dsh-button-outline-color:color-mix(in_srgb,var(--destructive)_30%,transparent)]
    [--accent:color-mix(in_srgb,var(--destructive)_8%,transparent)]`,
  dangerButton: `[--primary:var(--destructive)]
    [--primary:var(--destructive)]`,
  form: 'flex flex-col gap-3',
  field: 'flex flex-col gap-1',
  segments: 'self-start',
  label: 'text-sm leading-4.5 text-muted-foreground',
  rows: 'flex flex-col gap-2 m-0 p-0 border-0 [&>legend]:p-0 [&>legend]:mb-1',
  row: 'grid [grid-template-columns:minmax(0,1fr)_minmax(0,1.5fr)_auto_auto] items-center gap-2',
  argRow: 'grid [grid-template-columns:minmax(0,1fr)_auto] items-center gap-2',
  add: 'h-8',
  problems: 'm-0 pl-4.5 text-sm leading-4.5 text-destructive',
}

export default styles
