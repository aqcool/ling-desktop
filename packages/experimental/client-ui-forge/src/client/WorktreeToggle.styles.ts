/** Tailwind utilities for WorktreeToggle. */
const styles = {
  root: 'inline-flex min-w-0 max-w-full flex-wrap items-center gap-1',
  toggle: `inline-flex items-center gap-1.5 min-w-0 h-8 px-2 py-0 border-none rounded-md
    bg-transparent text-muted-foreground text-sm font-normal leading-5 whitespace-nowrap cursor-pointer
    [@media(hover:hover)]:[&:hover:not([data-disabled])]:bg-accent
    data-[disabled]:text-muted-foreground data-[disabled]:cursor-default
    [&:has(.ling-worktree-toggle-checkbox:focus-visible)]:[outline:3px_solid_var(--ring,var(--primary))]
    [&:has(.ling-worktree-toggle-checkbox:focus-visible)]:outline-offset-2`,
  base: `inline-flex items-center gap-1.5 min-w-0 h-8 px-2 has-[>svg]:px-2 py-0 whitespace-nowrap max-w-[200px] text-muted-foreground font-normal
    disabled:cursor-progress [@media(max-width:600px)]:max-w-30`,
  current: `inline-flex w-auto items-center gap-1.5 min-w-0 h-8 px-2 has-[>svg]:px-2 py-0 whitespace-nowrap max-w-[200px]
    text-muted-foreground font-normal [font-family:inherit] [&_svg]:flex-none [@media(max-width:600px)]:max-w-30`,
  named: 'max-w-[280px] [@media(max-width:600px)]:max-w-30',
  nameLabel: '[flex:0_1_auto] min-w-[4em] overflow-hidden text-foreground text-ellipsis',
  fromLabel: `[flex:0_100_auto] min-w-0 overflow-hidden text-muted-foreground text-ellipsis
    [@media(max-width:600px)]:hidden`,
  checkbox: `ling-worktree-toggle-checkbox flex-none w-3.5 h-3.5 m-0 [accent-color:var(--primary)]
    [cursor:inherit]`,
  baseLabel: 'min-w-0 overflow-hidden text-ellipsis',
  chevron: 'flex-none text-muted-foreground [transition:transform_120ms_ease]',
  chevronOpen: '[transform:rotate(180deg)]',
  anchor: 'flex-none min-w-0',
  menu: '[width:min(360px,calc(100vw_-_24px))]',
  menuRoot: 'flex flex-col box-border w-full min-w-0 min-h-0 text-foreground text-xs',
  rows: 'max-h-[300px] overflow-auto px-0 pt-0 pb-0.5',
  groupLabel: `flex items-baseline gap-2 min-w-0 px-2 pt-1.5 pb-1 text-muted-foreground text-xs
    leading-[15px]`,
  groupName: 'flex-none',
  groupRepository: 'min-w-0 ml-auto overflow-hidden [font-family:var(--font-mono)] text-ellipsis whitespace-nowrap',
  option: 'flex flex-1 items-center gap-2 min-w-0',
  optionName: 'min-w-0 overflow-hidden [font-family:var(--font-mono)] text-ellipsis whitespace-nowrap',
  remotePrefix: 'text-muted-foreground',
  tag: `flex-none px-[5px] py-0 rounded-sm bg-accent text-muted-foreground text-xs
    leading-4`,
  check: 'flex-none ml-auto text-primary',
  status: 'flex items-center gap-2 px-2 py-3 text-muted-foreground',
  footerLabel: 'flex-none',
  footerValue: 'min-w-0 ml-auto overflow-hidden text-muted-foreground text-ellipsis whitespace-nowrap',
  footerName: '[font-family:var(--font-mono)]',
}

export default styles
