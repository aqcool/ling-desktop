/** Tailwind utilities for TextShimmer. */
const styles = {
  root: 'relative inline-grid w-max max-w-full min-w-0 align-top text-inherit',
  content: 'flex items-center min-w-0',
  text: 'text-inherit [&[data-shimmer-text]::after]:[content:attr(data-shimmer-text)]',
  decoration: 'absolute inset-0 overflow-clip pointer-events-none select-none motion-reduce:hidden',
  sweep: `absolute inset-0 overflow-hidden text-muted-foreground
    [mask-image:linear-gradient(105deg,transparent_0%,black_40%_60%,transparent_100%)]
    [transform:translateX(-100%)] [&_*]:text-inherit! [&_[data-shimmer-decoration]]:bg-current`,
  highlight: 'size-full [transform:translateX(100%)]',
}

export default styles
