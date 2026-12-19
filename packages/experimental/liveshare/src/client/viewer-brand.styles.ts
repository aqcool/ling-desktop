/** Tailwind utilities for viewer-brand. */
const styles = {
  brand: `ling-viewer-brand-brand inline-flex flex-col justify-center gap-0 min-w-0 max-w-full h-6 text-foreground
    no-underline`,
  wordmark: `[@media(hover:hover)]:[.ling-viewer-brand-brand:hover_&]:underline flex-none text-xs font-semibold
    leading-3 [letter-spacing:0.01em]`,
  top: 'inline-flex items-center gap-1.5 min-w-0 max-w-full',
  owner: `max-w-full overflow-hidden text-muted-foreground text-xs font-normal leading-3 text-ellipsis
    whitespace-nowrap`,
  version: `flex-none px-1 py-0 rounded-sm text-primary-foreground
    [background:var(--foreground)] [font-family:var(--font-mono)] text-xs font-medium
    leading-3 whitespace-nowrap`,
}

export default styles
