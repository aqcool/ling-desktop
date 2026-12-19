/** Tailwind utilities for MenuSurface. */
const styles = {
  surface: `relative [anchor-name:var(--dsh-menu-anchor)] isolate
    [&[data-menu-phase='enter']>*]:[animation:dsh-context-menu-in_var(--dsh-menu-enter)_ease-out]
    [&[data-menu-phase='dismiss']>*]:[animation:dsh-context-menu-out_var(--dsh-menu-dismiss)_ease-in_both]
    [&[data-menu-phase='replace']>*]:[animation:dsh-context-menu-out_var(--dsh-menu-dismiss)_ease-in_both]
    [&[data-menu-phase='replace']>*]:[animation-duration:var(--dsh-menu-replace)]
    motion-reduce:[&[data-menu-phase]>*]:[animation-duration:0ms]`,
  backing: `rounded-(--dsw-radius-lg) hidden [html[data-platform='darwin']_&]:block
    [html[data-platform='darwin']_&]:fixed
    [html[data-platform='darwin']_&]:[position-anchor:var(--dsh-menu-anchor)]
    [html[data-platform='darwin']_&]:[top:anchor(top)] [html[data-platform='darwin']_&]:[left:anchor(left)]
    [html[data-platform='darwin']_&]:[width:anchor-size(width,0px)]
    [html[data-platform='darwin']_&]:[height:anchor-size(height,0px)] [html[data-platform='darwin']_&]:[z-index:-1]
    [html[data-platform='darwin']_&]:bg-background [html[data-platform='darwin']_&]:pointer-events-none
    data-[menu-phase=enter]:[animation:dsh-context-menu-in_var(--dsh-menu-enter)_ease-out]
    data-[menu-phase=dismiss]:[animation:dsh-context-menu-out_var(--dsh-menu-dismiss)_ease-in_both]
    data-[menu-phase=replace]:[animation:dsh-context-menu-out_var(--dsh-menu-dismiss)_ease-in_both]
    data-[menu-phase=replace]:[animation-duration:var(--dsh-menu-replace)]
    motion-reduce:data-[menu-phase]:[animation-duration:0ms]`,
  compact: 'rounded-(--dsw-radius-md)',
  material: `absolute inset-0 [z-index:-1] [border-radius:inherit] [background:var(--dsw-menu-surface-fill)]
    [backdrop-filter:var(--dsw-menu-backdrop-filter)] pointer-events-none`,
}

export default styles
