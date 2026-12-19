/** Shared Tailwind classes for the task catalog, editor, and task tab. */
export const headingInset = 'pt-7 [[data-platform=darwin]_&]:pt-[calc(28px+var(--dsh-frame-top-clearance,0px))]'

export const emptyState = 'flex flex-col items-center px-5 py-12 text-center text-sm leading-[1.6] text-muted-foreground'
export const emptyHeading = 'm-0 mb-2 text-sm leading-[1.6] font-normal'
export const emptyGlyph = 'mb-3 text-muted-foreground'
export const notice = 'mb-5 flex flex-wrap items-start gap-2 rounded-lg bg-sidebar px-3.5 py-3 text-xs leading-5 text-muted-foreground [&_p]:m-0 [&_p]:flex-1'
export const saveNotice = 'min-w-0 flex-1 truncate text-xs text-muted-foreground max-[761px]:hidden'

export const detailScroll = 'min-h-0 flex-1 overflow-auto pt-6 pb-7 pl-(--detail-gutter) pr-[max(0px,calc(var(--detail-gutter)-var(--detail-scrollbar-space,0px)))] max-[761px]:pt-5 [scrollbar-gutter:stable] '
export const dialog = 'box-border max-h-[calc(100dvh-48px)] [&>:last-child]:shrink-0'
export const dialogContent = 'min-h-0 overflow-y-auto overscroll-contain '

export const ruleRow = 'flex min-h-12 w-full items-center justify-between gap-3'
export const ruleLabel = 'max-w-1/2 shrink-0 wrap-anywhere text-sm leading-[1.6] text-foreground'

export const pickerOption = `flex cursor-pointer items-center justify-center text-sm leading-[1.6] text-foreground tabular-nums
  outline-none hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring
  aria-selected:bg-secondary aria-selected:inset-ring aria-selected:inset-ring-input`
