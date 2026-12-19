/** Tailwind utilities for ChangeRequestOverview. */
const styles = {
  rowAnchor: 'grid [grid-column:1_/_-1] [grid-template-columns:subgrid]',
  avatars: 'ling-change-request-overview-avatars inline-flex items-center',
  avatar: `ling-change-request-overview-avatar
    [.ling-change-request-overview-avatars>.ling-change-request-overview-avatar+&]:[margin-left:-5px]
    [.ling-change-request-overview-avatars>&]:ring-2 [.ling-change-request-overview-avatars>&]:ring-background
    inline-flex flex-none items-center justify-center box-border rounded-full 
    [background:var(--secondary)] text-muted-foreground text-xs font-semibold leading-[1]
    object-cover`,
  moreCount: 'ml-1 text-muted-foreground text-xs tabular-nums',
  action: 'text-primary whitespace-nowrap',
  menu: '[width:min(300px,calc(100vw_-_24px))] [max-height:min(420px,calc(100vh_-_48px))]',
  menuLabel: 'px-2 pt-1.5 pb-0.5 text-muted-foreground text-xs leading-[15px]',
  menuStatus: 'flex items-center justify-between gap-2 px-2 py-1.5 text-muted-foreground text-xs',
  check: 'flex items-center gap-3 w-full min-w-0',
  checkTime: 'flex-none ml-auto text-muted-foreground text-xs tabular-nums',
  reviewer: 'flex items-center gap-2 min-h-8 px-2 py-0 text-xs',
  who: 'inline-flex flex-1 items-baseline gap-1.5 min-w-0 text-foreground',
  kind: 'flex-none text-muted-foreground text-xs whitespace-nowrap',
  outcome: `inline-flex flex-none items-baseline gap-1 text-muted-foreground whitespace-nowrap
    [&_[data-tone='success']]:text-green-500
    [&_[data-tone='error']]:text-destructive
    [&_[data-tone='pending']]:text-amber-500`,
  older: 'text-muted-foreground text-xs [&::before]:[content:"·_"]',
  menuSearch: 'px-1 pt-1 pb-1.5',
  menuRows: 'max-h-[280px] overflow-auto',
  candidate: 'flex items-baseline gap-1.5 min-w-0',
  badge: `flex-none px-[5px] py-0 rounded-sm bg-accent text-muted-foreground text-xs
    leading-4`,
  issue: `rounded-sm text-primary tabular-nums no-underline
    data-[state=closed]:text-green-500 hover:underline
    hover:[text-underline-offset:2px]
    focus-visible:[outline:3px_solid_var(--ring,var(--primary))]
    focus-visible:outline-offset-1`,
}

export default styles
