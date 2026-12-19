/** Tailwind utilities for ConnectorsTab. */
const styles = {
  section: 'flex flex-col gap-3',
  headingRow: 'flex flex-wrap items-center [gap:8px_12px]',
  heading: 'm-0 text-sm font-medium leading-5 text-muted-foreground',
  actions: 'flex flex-wrap items-center justify-end gap-2 min-w-0 ms-auto',
  notice: 'flex items-center gap-2 m-0 text-sm leading-4.5 text-muted-foreground',
  list: 'flex flex-col gap-0.5 m-0 p-0 [list-style:none]',
  row: 'flex items-center gap-3.5 [margin:0_-8px] p-2 rounded-xl',
  link: 'relative active:[background:var(--secondary)] hover:bg-accent',
  icon: `inline-flex flex-none items-center justify-center w-12 h-12 [border:1px_solid_var(--input)]
    rounded-lg text-muted-foreground`,
  main: 'flex flex-1 flex-col gap-0.5 min-w-0',
  title: 'text-sm font-medium leading-5 wrap-anywhere',
  open: `self-start p-0 border-0 [background:none] text-inherit [font-family:inherit] text-start cursor-pointer
    [&::after]:content-[''] [&::after]:absolute [&::after]:inset-0 [&::after]:rounded-xl
    focus-visible:outline-none
    [&:focus-visible::after]:[outline:3px_solid_var(--ring,var(--primary))]
    [&:focus-visible::after]:outline-offset-2`,
  description: `[display:-webkit-box] overflow-hidden text-sm leading-4.5 text-muted-foreground
    [-webkit-box-orient:vertical] [-webkit-line-clamp:1]`,
  end: 'relative z-1 inline-flex flex-none items-center',
  pageHead: 'flex items-center justify-between gap-3',
  pageMain: 'flex flex-col gap-2 min-w-0 mt-5',
  pageTitleRow: 'flex flex-wrap items-center gap-2 min-w-0',
  pageTitle: 'm-0 text-xl font-medium leading-7',
  pageDescription: 'm-0 text-sm leading-5.5 text-muted-foreground',
  preview: 'block max-w-full h-auto mt-8 rounded-md',
}

export default styles
