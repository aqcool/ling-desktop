/** Tailwind utilities for ReviewThreads. */
const styles = {
  card: `box-border [width:calc(100%_-_20px)] max-w-[720px] m-2.5 [border:1px_solid_var(--input)]
    rounded-md [background:var(--background)] text-foreground
    text-sm font-normal font-sans [font-family:Inter,var(--font-sans)] [white-space:normal] px-3 py-2.5
    focus:outline-none
    focus-visible:[outline:3px_solid_var(--ring,var(--primary))]
    focus-visible:[outline-offset:-1px] [[data-forge-comments]>&]:w-auto [[data-forge-comments]>&]:[max-width:none]
    [[data-forge-comments]>&]:m-0 data-[resolved]:
    data-[resolved]:
    data-[resolved]:bg-popover
    [@container(max-width:479px)]:[width:calc(100%_-_12px)] [@container(max-width:479px)]:m-1.5`,
  folded: `box-border [width:calc(100%_-_20px)] max-w-[720px] m-2.5 [border:1px_solid_var(--input)]
    rounded-md [background:var(--background)] text-foreground
    text-sm font-normal font-sans [font-family:Inter,var(--font-sans)] [white-space:normal]
    [[data-forge-comments]>&]:w-auto [[data-forge-comments]>&]:[max-width:none] [[data-forge-comments]>&]:m-0 flex
    items-center gap-1.5 min-h-8 px-3 py-1 text-muted-foreground [&>svg]:flex-none
    [&>svg]:text-green-500
    [@container(max-width:479px)]:[width:calc(100%_-_12px)] [@container(max-width:479px)]:m-1.5`,
  foldedText: 'min-w-0 overflow-hidden text-ellipsis whitespace-nowrap',
  header: 'flex flex-wrap items-center gap-1.5 mb-2',
  place: 'min-w-0 text-muted-foreground text-xs wrap-anywhere',
  recordHeader: 'flex items-start gap-1.5 mb-2',
  recordInfo: 'flex flex-1 flex-wrap items-center gap-1.5 min-w-0 min-h-5',
  plain: 'whitespace-pre-wrap wrap-anywhere',
  spacer: 'flex-1',
  link: `inline-flex flex-none items-center gap-0.5 p-0 text-primary
    disabled:text-muted-foreground disabled:cursor-default
    [@media(hover:hover)]:[&:not(:disabled):hover]:underline`,
  turned: '[transform:rotate(-90deg)]',
  comments: 'flex flex-col gap-3',
  comment: 'flex gap-2 min-w-0',
  avatar: `inline-flex flex-none items-center justify-center overflow-hidden rounded-full  bg-accent
    text-muted-foreground font-medium leading-[1] select-none [&_img]:block [&_img]:w-full [&_img]:h-full
    [&_img]:rounded-full  [&_img]:object-cover`,
  commentMain: 'flex-1 min-w-0',
  commentHeader: 'flex flex-wrap items-center gap-1.5 min-h-5',
  login: 'font-medium wrap-anywhere',
  time: 'text-muted-foreground text-xs',
  body: 'min-w-0 mt-0.5 wrap-anywhere',
  actions: 'flex flex-wrap gap-1 [margin:10px_-8px_-4px]',
  form: 'mt-2.5',
  formActions: 'flex flex-wrap items-center justify-end gap-2 mt-2',
  replyPrompt: `block box-border w-full min-h-8 mt-2.5 px-3 py-1.5 text-muted-foreground text-start
    cursor-text`,
  menuAnchor: 'inline-flex flex-none',
  icon: `inline-flex items-center justify-center w-5 h-5 p-0 [&[aria-expanded="true"]]:bg-accent
    [&[aria-expanded="true"]]:text-foreground`,
  confirm: 'flex flex-wrap items-center gap-2 mt-2',
  confirmText: 'flex-auto min-w-0 text-muted-foreground wrap-anywhere',
  confirmError: 'basis-full mt-0',
  actionError: 'basis-full mt-0 px-2',
  excerpt: `mb-2.5 overflow-x-auto [border:1px_solid_var(--border)] rounded-sm
    text-[length:var(--dsh-code-font-size,var(--text-xs))] leading-normal font-mono font-normal`,
  original: `mb-2.5 overflow-x-auto [border:1px_solid_var(--border)] rounded-sm
    text-[length:var(--dsh-code-font-size,var(--text-xs))] leading-normal font-mono font-normal max-h-[320px] overflow-auto`,
  excerptLine: 'min-h-5 px-2.5 py-0 leading-5 whitespace-pre',
  originalLine: 'min-h-5 px-2.5 py-0 leading-5 whitespace-pre grid [grid-template-columns:max-content_minmax(0,1fr)] gap-3',
  excerptHeader: 'text-muted-foreground',
  added: '[background:color-mix(in_oklab,_var(--color-green-500)_10%,_transparent)]',
  deleted: '[background:color-mix(in_oklab,_var(--destructive)_10%,_transparent)]',
  originalNumber: 'min-w-[3ch] text-muted-foreground text-right select-none',
  marked: 'bg-accent',
  originalNote: 'px-2.5 py-2 text-muted-foreground [font-family:Inter,var(--font-sans)]',
  outdated: '[border-top:1px_solid_var(--input)] pb-0.5',
  outdatedHeader: `flex items-center gap-1.5 min-h-8 px-3 py-0 text-muted-foreground text-sm font-normal font-sans
    [font-family:Inter,var(--font-sans)]`,
}

export default styles
