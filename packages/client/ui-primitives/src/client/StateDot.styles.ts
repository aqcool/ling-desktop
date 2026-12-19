/** Tailwind utilities for StateDot. */
const styles = {
  dot: `relative inline-block flex-none [&::after]:content-[''] [&::after]:absolute [&::after]:inset-[20%]
    [&::after]:rounded-full  [&::after]:bg-current
    data-[state=done]:text-green-500
    data-[state=warning]:text-amber-500 data-[state=error]:text-destructive
    data-[state=idle]:text-muted-foreground`,
  spinner: 'ling-state-dot-spinner relative inline-block flex-none text-muted-foreground',
  spinnerTrack: `absolute box-border [border:var(--dsh-state-dot-stroke)_solid_currentColor] rounded-full 
    [inset:var(--dsh-state-dot-inset)] opacity-25`,
  spinnerArc: `absolute box-border [border:var(--dsh-state-dot-stroke)_solid_currentColor] rounded-full 
    [top:var(--dsh-state-dot-inset)] [width:calc(200%_-_2_*_var(--dsh-state-dot-inset))]
    [height:calc(100%_-_2_*_var(--dsh-state-dot-inset))] [forced-color-adjust:none] [will-change:transform]
    [.ling-state-dot-spinner-clip[data-side='left']_&]:[left:var(--dsh-state-dot-inset)]
    [.ling-state-dot-spinner-clip[data-side='left']_&]:[border-color:currentColor_transparent_transparent_currentColor]
    [.ling-state-dot-spinner-clip[data-side='left']_&]:[transform:rotate(81deg)]
    [.ling-state-dot-spinner-clip[data-side='right']_&]:[right:var(--dsh-state-dot-inset)]
    [.ling-state-dot-spinner-clip[data-side='right']_&]:[border-color:currentColor_currentColor_transparent_transparent]
    [.ling-state-dot-spinner-clip[data-side='right']_&]:[transform:rotate(-81deg)]
    [@media(forced-colors:active)]:[.ling-state-dot-spinner-clip[data-side='left']_&]:[border-color:CanvasText_transparent_transparent_CanvasText]
    [@media(forced-colors:active)]:[.ling-state-dot-spinner-clip[data-side='right']_&]:[border-color:CanvasText_CanvasText_transparent_transparent]`,
  spinnerRotor: 'absolute inset-0 motion-safe:will-change-transform',
  spinnerClip: `ling-state-dot-spinner-clip absolute top-0 w-1/2 h-full overflow-hidden data-[side=left]:left-0
    data-[side=right]:right-0`,
  step: `inline-flex flex-none items-center justify-center box-border rounded-full 
    [border:1.5px_solid_var(--muted-foreground)] text-primary-foreground
    data-[state=done]:[border-color:var(--color-green-500)]
    data-[state=done]:[background:var(--color-green-500)]
    data-[state=error]:[border-color:var(--destructive)]
    data-[state=error]:[background:var(--destructive)]
    data-[state=warning]:[border-color:var(--color-amber-500)]`,
}

export default styles
