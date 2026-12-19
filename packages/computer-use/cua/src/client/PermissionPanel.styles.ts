/** Tailwind utilities for PermissionPanel. */
const styles = {
  panels: 'ling-permission-panel-panels grid gap-8 m-0 text-sm',
  panel: `grid gap-3 min-w-0 [&_p]:m-0 [&_p]:text-muted-foreground [&_p]:leading-[1.6] [&_h3]:m-0 [&_h3]:text-sm
    [&_h3]:leading-5 [&_h3]:font-medium [&_h4]:m-0 [&_h4]:text-sm [&_h4]:font-medium
    [&_h4]:text-muted-foreground [&_strong]:font-medium`,
  guidance: 'grid gap-3 wrap-anywhere [&_p]:m-0 [&_p]:text-muted-foreground [&_p]:leading-[1.6]',
  introCaution: 'text-foreground font-medium',
  caution: `flex flex-wrap items-start justify-between gap-3 px-3.5 py-3 rounded-lg
    [background:color-mix(in_oklab,_var(--color-amber-500)_10%,_transparent)]`,
  dangerNotice: `flex flex-wrap items-start justify-between gap-3 px-3.5 py-3 rounded-lg
    [background:color-mix(in_srgb,var(--destructive)_8%,transparent)]`,
  noticeMain: 'flex items-start gap-2 flex-1 min-w-[180px]',
  cautionIcon: 'inline-flex flex-none mt-[3px] text-amber-500',
  dangerIcon: 'inline-flex flex-none mt-[3px] text-destructive',
  cautionBody: 'ling-permission-panel-caution-body flex flex-col gap-1 min-w-0 wrap-anywhere',
  cautionTitle: '[.ling-permission-panel-caution-body_&]:text-foreground [.ling-permission-panel-caution-body_&]:font-medium',
  card: `min-w-0 [border:1px_solid_var(--border)] rounded-lg
    [background:var(--card)]
    [&>*+*]:[border-top:1px_solid_var(--border)]`,
  permission: `flex flex-wrap items-center gap-3 p-4 min-h-20 box-border [&>div:first-child]:flex-1
    [&>div:first-child]:min-w-[140px] [&>div:first-child]:flex [&>div:first-child]:flex-col
    [&>div:first-child]:gap-1`,
  apps: `[&_li]:flex [&_li]:flex-wrap [&_li]:items-center [&_li]:gap-3 [&_li>div]:flex-1 [&_li>div]:min-w-[140px] grid
    p-0 m-0 [list-style:none] [&_li]:px-0 [&_li]:py-3 [&_li:last-child]:pb-0`,
  group: 'p-4 grid gap-1',
  emptyState: 'p-4',
  notice: 'p-4 flex flex-wrap items-center gap-2',
  error: '[.ling-permission-panel-panels_&]:text-destructive [.ling-permission-panel-panels_&]:wrap-anywhere',
  application: 'flex items-center gap-2.5 [&_strong]:min-w-0 [&_strong]:wrap-anywhere [&_img]:shrink-0 [&_img]:object-contain',
  applicationBadge: `inline-flex items-center gap-1.5 max-w-full px-1.5 py-0.5 [border:1px_solid_var(--border)]
    rounded-sm text-foreground align-middle [&_img]:shrink-0 [&_img]:object-contain
    [&>span]:min-w-0 [&>span]:wrap-anywhere [.ling-permission-panel-skeleton-copy_&]:text-transparent
    [.ling-permission-panel-skeleton-copy_&]:bg-accent
    [.ling-permission-panel-skeleton-copy_&]:rounded-sm`,
  skeletonCopy: `ling-permission-panel-skeleton-copy [&_strong]:text-transparent
    [&_strong]:bg-accent [&_strong]:rounded-sm
    [&_p]:text-transparent`,
  appPlaceholder: 'w-[160px] h-[1.6em]',
  pendingHint: 'invisible',
  permissionAction: 'w-[168px] shrink-0',
  buttonPlaceholder: `w-[168px] shrink-0 inline-block max-w-full rounded-sm
    bg-accent h-7`,
  appsPlaceholder: `inline-block max-w-full rounded-sm bg-accent block
    text-transparent`,
  iconPlaceholder: 'grid place-items-center w-8 h-8 shrink-0 text-muted-foreground',
  iconUnavailable: 'grid place-items-center w-8 h-8 shrink-0 text-amber-500',
  preview: 'block w-full h-auto mb-6',
}

export default styles
