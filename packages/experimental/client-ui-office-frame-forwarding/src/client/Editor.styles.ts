/** Tailwind utilities for Editor. */
const styles = {
  editor: 'flex flex-col min-h-0 h-full text-foreground [background:var(--popover)]',
  toolAnchor: 'inline-flex flex-none',
  toolButton: `[button&]:h-7.5 [button&]:min-w-7.5 [button&]:gap-1.5 [button&]:px-2 [button&]:py-0
    [button&]:rounded-sm [button&]:bg-transparent [button&]:text-muted-foreground
    [button&]:[transition:background-color_120ms,color_120ms]
    [@media(hover:hover)]:[button&:hover:not(:disabled)]:text-foreground
    [@media(hover:hover)]:[button&:hover:not(:disabled)]:bg-accent [button&[aria-pressed=true]]:text-foreground
    [button&[aria-pressed=true]]:[background:var(--secondary)]
    [button&[aria-pressed=true]]:inset-ring-1 [button&[aria-pressed=true]]:inset-ring-ring
    [button&:focus-visible]:[outline:2px_solid_var(--ring,var(--primary))]
    [button&:focus-visible]:outline-offset-2 [button&:disabled]:opacity-35`,
  iconButton: '[button&]:w-7.5 [button&]:p-0',
  viewport: 'flex-auto min-h-0 overflow-auto relative [touch-action:pan-x_pan-y]',
  document: 'relative flex-none mx-auto my-0 [.ling-editor-slide-viewport_&]:m-auto',
  slideViewport: 'ling-editor-slide-viewport flex p-4 box-border',
  surface: 'sticky top-0 left-0 z-1',
  frameMount: 'absolute inset-0 overflow-hidden pointer-events-none',
  playing: '[background:var(--background)]',
  canvas: 'relative z-1 block select-none w-full h-full outline-none',
  error: `
    text-xs px-3 py-2 text-foreground
    bg-popover`,
  notice: `
    text-xs px-3 py-2 text-foreground
    bg-popover`,
  viewMount: 'h-full min-h-0',
  presentationLayer: 'fixed inset-0 z-1000 [-webkit-app-region:no-drag]',
  pagePreviews: 'z-2 absolute inset-0 overflow-hidden pointer-events-none',
  pageGaps: 'z-1 absolute inset-0 overflow-hidden pointer-events-none',
  pageGap: 'absolute left-0 w-full [background:var(--popover)] pointer-events-none',
  opening: `[font-family:var(--font-sans,sans-serif)] text-[length:var(--dsh-content-font-size,var(--text-sm))] leading-[1.5] flex-col
    gap-3 flex flex-1 items-center justify-center min-h-0`,
  painting: `[font-family:var(--font-sans,sans-serif)] text-[length:var(--dsh-content-font-size,var(--text-sm))] leading-[1.5] absolute
    inset-0 z-3 [background:var(--popover)] flex flex-col gap-3 items-center justify-center
    pointer-events-none`,
  pageLoading: `[font-family:var(--font-sans,sans-serif)] text-[length:var(--dsh-content-font-size,var(--text-sm))] leading-[1.5] z-3
    flex-col gap-3 text-foreground absolute flex items-center justify-center pointer-events-none
    [background:var(--popover)]`,
  documentArea: 'relative flex flex-1 min-h-0 overflow-hidden',
  sheet: 'grid [grid-template-columns:42px_minmax(0,1fr)] [grid-template-rows:22px_minmax(0,1fr)]',
  headerCorner: `appearance-none p-0 [font-family:inherit] cursor-default overflow-hidden relative
    [border-bottom:1px_solid_var(--input)] [border-right:1px_solid_var(--input)]
    focus-visible:[outline-offset:-2px]`,
  columnHeaders: 'relative overflow-hidden border-b border-border [&>div]:absolute [&>div]:inset-0 [&>div]:will-change-transform',
  rowHeaders: 'relative overflow-hidden border-r border-border [&>div]:absolute [&>div]:inset-0 [&>div]:will-change-transform',
  viewControls: 'bottom-7 [max-width:calc(100%_-_28px)]',
  playbackControls: `absolute z-2 [inset-inline-start:50%] bottom-7 flex items-center gap-1 px-1.5 py-1
    [border:1px_solid_var(--input)] rounded-lg text-foreground
    [background:var(--background)] shadow-lg
    [transform:translateX(-50%)] data-[visible=false]:opacity-0 data-[visible=false]:pointer-events-none`,
}

export default styles
