/** Tailwind utilities for views. */
const styles = {
  root: 'flex flex-col w-full h-full min-w-0 min-h-0 bg-background isolate',
  notice: 'm-0 px-4 py-3 text-muted-foreground [font-size:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))]',
  titleIcon: 'inline-flex shrink-0 items-center justify-center w-4 h-4',
  guideEntry: `flex gap-3.5 items-center box-border w-full min-h-14 px-5 py-3.5 text-left
    [border-radius:var(--dsl-guide-entry-radius,var(--radius-xl))]`,
  guideIcon: 'flex flex-none items-center justify-center w-6.5 h-6.5',
  guideText: 'flex flex-1 flex-col gap-[3px] min-w-0',
  guideTitle: 'overflow-hidden text-sm leading-[1.4] whitespace-nowrap text-ellipsis',
  guideDescription: `overflow-hidden text-muted-foreground text-xs leading-[1.4] whitespace-nowrap
    text-ellipsis`,
  selectionAction: 'px-2.5 py-[5px] [border-inline-start:1px_solid_var(--input)] whitespace-nowrap',
  assistantAction: `inline-flex items-center justify-center w-7
    h-7 p-1.5 text-muted-foreground
    [&_svg]:flex-none [&_svg]:w-4
    [&_svg]:h-4`,
  dialogInput: 'box-border w-full h-11 px-3.5 py-[7px] disabled:text-muted-foreground',
  dialogError: 'mt-2 text-xs leading-4.5 text-destructive',
  dialogStatus: 'text-xs leading-4.5 text-muted-foreground',
  dangerAction: '[&:not(:disabled)]:text-destructive',
  activityList: 'mx-0 mt-0 mb-2 pl-4.5 text-sm leading-5 text-foreground [&_li]:wrap-anywhere',
}

export default styles
