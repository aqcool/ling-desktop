/** Tailwind utilities for SubmitReview. */
const styles = {
  modal: '[width:min(520px,100%)] max-h-full',
  content: 'min-h-0 overflow-y-auto',
  form: 'flex flex-col gap-4 min-w-0 text-sm font-normal font-sans [font-family:Inter,var(--font-sans)]',
  count: 'text-muted-foreground',
  input: 'min-h-28',
  summary: 'flex flex-col gap-2',
  hint: 'text-muted-foreground',
  decisions: `flex flex-wrap [gap:8px_20px] [&_label]:inline-flex [&_label]:items-center [&_label]:gap-1.5 [&_label]:min-h-7
    [&_label]:text-foreground [&_label]:cursor-pointer [&_input]:flex-none [&_input]:w-4 [&_input]:h-4
    [&_input]:m-0 [&_input]:[accent-color:var(--primary)] [&_input]:[cursor:inherit]
    [&_input:focus-visible]:[outline:3px_solid_var(--ring,var(--primary))]
    [&_input:focus-visible]:outline-offset-2 [&_label:has(input:disabled)]:cursor-default
    [&_label:has(input:disabled)]:opacity-50`,
  error: 'text-destructive wrap-anywhere',
  reconcile: 'flex flex-wrap gap-2',
  discard: 'me-auto',
  confirm: `flex flex-wrap items-center gap-2 px-3 py-2.5 [border:1px_solid_var(--input)]
    rounded-md 
    bg-popover`,
  confirmText: 'flex-auto min-w-0 wrap-anywhere',
}

export default styles
