/** Tailwind utilities for ChangedFiles. */
const styles = {
  root: 'box-border w-full min-w-0 flex flex-col min-h-0 text-foreground text-xs',
  search: 'p-2 [@media(pointer:coarse)]:[&_input]:text-base',
  rows: 'overflow-auto min-h-0 px-1 pt-0 pb-1.5',
  row: `box-border flex items-center gap-1.5 w-full min-w-0 min-h-7.5 px-1.5 py-1 text-start [&_svg]:flex-none
    [@media(pointer:coarse)]:min-h-11`,
  name: 'ling-changed-files-name flex-1 [.ling-changed-files-viewed_&]:text-muted-foreground',
  threads: `ling-changed-files-threads flex-none min-w-4 px-[5px] py-0 box-border rounded-sm
    [background:color-mix(in_srgb,var(--primary)_12%,transparent)]
    text-primary text-xs leading-4 text-center`,
  selected: 'bg-accent',
  viewed: `ling-changed-files-viewed
    [&>:not(.ling-changed-files-chevron):not(.ling-changed-files-name):not(.ling-changed-files-threads)]:opacity-50`,
  chevron: 'ling-changed-files-chevron inline-flex [flex:0_0_12px]',
  collapsed: '[transform:rotate(-90deg)]',
  empty: 'px-2 py-3 text-muted-foreground',
  menu: '[width:min(360px,calc(100vw_-_24px))]',
  trigger: `inline-flex items-center gap-1 h-7 px-2 py-0 whitespace-nowrap
    disabled:text-muted-foreground disabled:cursor-default min-w-0 max-w-full`,
  anchor: 'min-w-0 max-w-full',
  triggerLabel: 'min-w-0 overflow-hidden text-ellipsis',
  triggerChevron: 'flex-none',
  searchInput: 'box-border w-full max-w-full [&_input::placeholder]:text-muted-foreground',
}

export default styles
