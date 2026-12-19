/** Tailwind utilities for ReviewComposer. */
const styles = {
  root: `ling-review-composer-root box-border [width:calc(100%_-_20px)] max-w-[680px] m-2.5 p-3
    [border:1px_solid_var(--input)] rounded-lg
    bg-popover text-foreground text-sm font-normal font-sans
    [font-family:Inter,var(--font-sans)] [white-space:normal]
    focus-within:[border-color:var(--border)] [[data-forge-comments]>&]:w-auto
    [[data-forge-comments]>&]:[max-width:none] [[data-forge-comments]>&]:m-0`,
  title: 'mb-3 text-muted-foreground wrap-anywhere',
  input: `block box-border w-full h-22 min-h-22 [contain:strict] px-3 py-2.5 resize-y
    [&::placeholder]:text-muted-foreground
    focus:[border-color:var(--primary)] [.ling-review-composer-root_&]:p-0`,
  actions: 'flex flex-wrap items-center justify-end gap-2 pt-2.5 mt-2.5 [border-top:1px_solid_var(--border)]',
  cancel: 'me-auto',
  error: 'mt-2 text-destructive wrap-anywhere',
  gitAction: 'inline-flex flex-none items-stretch',
  gitMain: '[border-start-end-radius:0] [border-end-end-radius:0]',
  gitArrow: `w-7.5 p-0 [border-start-start-radius:0] [border-end-start-radius:0]
    [border-inline-start:1px_solid_color-mix(in_srgb,var(--primary-foreground)_25%,transparent)]`,
  gutter: 'relative',
  line: `block w-full h-full p-0 [text-align:inherit] select-none touch-pan-y
    hover:text-primary [@media(pointer:coarse)]:min-h-7`,
  selected: 'bg-accent [outline:1px_solid_var(--border)] [outline-offset:-1px]',
  add: `absolute z-1 [inset-inline-start:calc(100%_-_4px)] top-1/2 [transform:translateY(-50%)] inline-flex
    items-center justify-center w-5.5 h-5.5 p-0 text-primary-foreground
    select-none
    [[data-review]:not([data-split]):not([data-single-side])_[data-review-side="L"]_&]:[inset-inline-start:calc(100%_+_var(--forge-number-width,3.5em)_-_4px)]`,
  hoverAdd: `absolute z-1 [inset-inline-start:calc(100%_-_4px)] top-1/2 [transform:translateY(-50%)] inline-flex
    items-center justify-center w-5.5 h-5.5 p-0 border-0 rounded-sm
    [background:var(--primary)] text-primary-foreground
    [font:inherit] cursor-pointer select-none
    [[data-review]:not([data-split]):not([data-single-side])_[data-review-side="L"]_&]:[inset-inline-start:calc(100%_+_var(--forge-number-width,3.5em)_-_4px)]
    hidden [@media(hover:hover)]:[[data-diff-side]:hover_&]:inline-flex
    [@media(hover:hover)]:[[data-diff-line]:hover_&]:inline-flex`,
}

export default styles
