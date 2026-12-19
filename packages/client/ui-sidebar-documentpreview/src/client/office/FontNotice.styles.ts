/** Tailwind utilities for FontNotice. */
const styles = {
  anchor: 'ling-font-notice-anchor inline-flex flex-none',
  warning: `[.ling-font-notice-anchor_&]:text-amber-500
    [@media(hover:hover)]:[.ling-font-notice-anchor_&:hover]:text-amber-500
    [.ling-font-notice-anchor_&[aria-expanded='true']]:[background:color-mix(in_oklab,_var(--color-amber-500)_10%,_transparent)]
    [@media(hover:hover)]:[.ling-font-notice-anchor_&:hover]:[background:color-mix(in_oklab,_var(--color-amber-500)_10%,_transparent)]`,
  panelHeader: 'flex items-center justify-between gap-3 [&_h3]:m-0 [&_h3]:text-sm [&_h3]:font-semibold',
  description: 'mx-0 mt-2 mb-4 text-muted-foreground',
  count: 'mx-0 mt-0 mb-1.5 text-xs text-muted-foreground',
  fonts: `m-0 p-0 [list-style:none] wrap-anywhere [&_li]:px-0 [&_li]:py-2
    [&_li]:[border-top:1px_solid_var(--border)]`,
}

export default styles
