/** Tailwind utilities for launcher. */
const styles = {
  launcher: `fixed right-4 bottom-4 flex items-center justify-center w-8.5 h-8.5 p-0
     `,
  badge: `absolute [top:-4px] [right:-4px] flex items-center justify-center box-border min-w-4.5 h-4.5 px-1 py-0
    rounded-full  [background:var(--destructive)]
    text-primary-foreground text-xs leading-3.5 font-medium
    pointer-events-none`,
  menu: 'min-w-[260px]',
  capture: 'flex gap-3 items-baseline justify-between',
  duration: 'text-muted-foreground tabular-nums',
}

export default styles
