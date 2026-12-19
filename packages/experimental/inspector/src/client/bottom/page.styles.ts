/** Tailwind utilities for page. */
const styles = {
  panel: `relative flex flex-col [height:var(--inspector-height)] min-h-0 overflow-hidden bg-background
    [border-top:1px_solid_var(--input)] box-border [&[hidden]]:hidden`,
  header: `flex flex-none items-center justify-between gap-2 min-w-0 h-8.5 px-2 py-0 text-foreground text-sm
    leading-5 [border-bottom:1px_solid_var(--border)] box-border`,
  close: 'w-7 p-0 text-muted-foreground',
  resize: `absolute [inset:0_0_auto] h-1.5 cursor-row-resize touch-none select-none focus-visible:bg-accent
    hover:bg-accent`,
  body: 'flex flex-1 flex-col min-w-0 min-h-0 overflow-hidden',
  tabPanel: 'flex flex-1 flex-col min-w-0 min-h-0 [&[hidden]]:hidden',
  page: 'block flex-1 w-full h-0 min-w-0 min-h-0 border-0',
  failure: `flex flex-1 flex-col items-center justify-center gap-2 p-4 text-muted-foreground text-sm leading-5
    text-center`,
  failureMessage: 'm-0 text-destructive',
}

export default styles
