/** Tailwind utilities for ChangeStatus. */
const styles = {
  control: 'inline-flex flex-none',
  toggle: `inline-flex flex-none items-center justify-center w-7 h-7 p-0 [&[aria-expanded='true']]:bg-accent
    [&[aria-expanded='true']]:text-foreground focus-visible:[outline-offset:-2px]`,
  panel: `absolute z-4 [top:calc(100%_+_4px)] [inset-inline-end:8px] flex flex-col gap-3 box-border
    [width:min(340px,calc(100%_-_16px))] [max-height:calc(100vh_-_220px)] [max-height:calc(100dvh_-_220px)] p-2.5
    overflow-auto rounded-lg [background:var(--background)]
    shadow-lg text-foreground text-sm font-normal font-sans focus:outline-none`,
}

export default styles
