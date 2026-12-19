/** Tailwind utilities for Translation. */
const styles = {
  toolbar: 'ling-translation-toolbar flex items-center flex-wrap gap-1 min-h-7 mb-1',
  viewToggle: `[.ling-translation-toolbar>&]:[margin-inline-start:-10px]
    [.ling-translation-toolbar>&]:text-muted-foreground`,
  failure: 'text-foreground [font-size:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))]',
  field: `flex flex-col gap-2 [&_label]:text-sm [&_label]:text-foreground [&_select]:min-h-8
    [&_select]:[border:1px_solid_var(--border)] [&_select]:rounded-md
    [&_select]:bg-background [&_select]:text-foreground [&_select]:px-2 [&_select]:py-0 [&_select]:[font:inherit]`,
  notice: 'm-0 text-sm leading-5 text-muted-foreground',
}

export default styles
