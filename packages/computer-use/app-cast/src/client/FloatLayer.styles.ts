/** Tailwind utilities for FloatLayer. */
const styles = {
  layer: 'fixed top-0 left-0 w-0 h-0 z-65',
  panel: `ling-float-layer-panel fixed touch-none [-webkit-user-select:none] select-none
    data-[returning]:[transition:left_300ms_var(--ease-in-out),top_300ms_var(--ease-in-out)]
    motion-reduce:data-[returning]:transition-none`,
  surface: `absolute inset-0 grid place-items-center overflow-hidden rounded-xl
    bg-popover 
    shadow-lg cursor-grab active:cursor-grabbing [&[data-dragging]::before]:content-['']
    [&[data-dragging]::before]:fixed [&[data-dragging]::before]:inset-0 [&[data-dragging]::before]:[z-index:-1]
    [&[data-dragging]::before]:pointer-events-auto`,
  corner: `[&[data-dragging]::before]:content-[''] [&[data-dragging]::before]:fixed [&[data-dragging]::before]:inset-0
    [&[data-dragging]::before]:[z-index:-1] [&[data-dragging]::before]:pointer-events-auto absolute w-4 h-4
    data-[corner=nw]:top-0 data-[corner=nw]:left-0 data-[corner=nw]:cursor-nwse-resize data-[corner=ne]:top-0
    data-[corner=ne]:right-0 data-[corner=ne]:cursor-nesw-resize data-[corner=sw]:bottom-0 data-[corner=sw]:left-0
    data-[corner=sw]:cursor-nesw-resize data-[corner=se]:right-0 data-[corner=se]:bottom-0
    data-[corner=se]:cursor-nwse-resize`,
  screen: 'absolute inset-0',
  overlay: 'absolute overflow-hidden top-0 left-0 w-full h-full pointer-events-none',
  spinner: 'relative [grid-area:1_/_1] text-muted-foreground',
  notice: `relative [grid-area:1_/_1] max-w-full box-border m-0 px-6 py-0 text-muted-foreground text-sm leading-5
    text-center wrap-anywhere [&_p]:m-0`,
  actions: `flex flex-wrap justify-center gap-2 mt-2 [&_button]:px-2.5 [&_button]:py-0.5
    [&_button]:[border:1px_solid_var(--border)] [&_button]:rounded-sm [&_button]:text-foreground
    [&_button]:[background:var(--popover)] [&_button]:[font:inherit]
    [&_button]:cursor-pointer`,
  caption: `absolute [inset-inline:0] bottom-0 px-6 pt-1.5 pb-2 overflow-hidden text-foreground
    [background:color-mix(in_srgb,var(--popover)_76%,transparent)]
    [backdrop-filter:blur(8px)] text-xs leading-4.5 whitespace-nowrap text-ellipsis opacity-0
    pointer-events-none [transition:opacity_150ms_var(--ease-in-out)]
    [.ling-float-layer-panel:focus-within_&]:opacity-100
    [@media(hover:hover)]:[.ling-float-layer-panel:hover_&]:opacity-100 motion-reduce:transition-none`,
  close: `absolute top-2.5 right-2.5 grid place-items-center w-6.5 h-6.5 p-0 
    [backdrop-filter:blur(8px)] opacity-0 pointer-events-none
    [transition:opacity_150ms_var(--ease-in-out)]
    [.ling-float-layer-panel:focus-within_&]:opacity-100
    [.ling-float-layer-panel:focus-within_&]:pointer-events-auto
    [@media(hover:hover)]:[.ling-float-layer-panel:hover_&]:opacity-100
    [@media(hover:hover)]:[.ling-float-layer-panel:hover_&]:pointer-events-auto [@media(hover:none)]:opacity-100
    [@media(hover:none)]:pointer-events-auto motion-reduce:transition-none`,
}

export default styles
