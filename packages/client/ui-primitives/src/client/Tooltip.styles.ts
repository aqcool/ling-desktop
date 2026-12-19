/** Tailwind utilities for Tooltip. */
const styles = {
  bubble: `inline-flex z-100 w-max box-border
    [max-width:min(50vw,calc(100vw_-_24px))] [max-height:calc(100vh_-_24px)]
    whitespace-pre-line wrap-break-word pointer-events-none data-[portal]:z-1100
    [:where(html[data-platform='darwin'])_&]:[-webkit-app-region:no-drag] data-[pinned]:pointer-events-auto
    motion-reduce:animate-none`,
  body: 'relative inline-flex min-w-0 max-h-[calc(100dvh-36px)] [align-items:safe_center] gap-2 overflow-auto',
  label: 'min-w-0',
}

export default styles
