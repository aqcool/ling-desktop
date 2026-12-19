/** Tailwind utilities for Pointer. */
const styles = {
  motion: `ling-pointer-motion absolute inset-0 w-full h-full pointer-events-none [--down:75ms]
    [--contact:calc(var(--press)_+_var(--down))] [--lift:calc(var(--contact)_+_var(--hold))]
    [--release:var(--lift)] [--lift-duration:60ms] [--press-again:calc(var(--lift)_+_var(--lift-duration))]
    [--second-down:58.5ms] [--second:calc(var(--press-again)_+_var(--second-down))]
    [--slide-start:calc(var(--contact)_+_200ms)] [--slide:max(60ms,var(--drag))]
    data-[static]:[--slide-start:calc(var(--begin)_+_200ms)] data-[static]:[--slide:0ms]`,
  travel: `absolute inset-0 w-full h-full pointer-events-none [transform:var(--at)]
    [animation:ling-approach_var(--travel)_cubic-bezier(0.2,0,0.2,1)_var(--begin)_backwards]
    [.ling-pointer-motion[data-static]_&]:animate-none`,
  slide: `absolute inset-0 w-full h-full pointer-events-none [--release:calc(var(--slide-start)_+_var(--slide))]
    [transform:var(--delta)]
    [animation:ling-slide_var(--ling-slide)_cubic-bezier(0.2,0,0.2,1)_var(--ling-slide-start)_backwards]`,
  trace: `absolute inset-0 w-full h-full pointer-events-none [stroke:var(--primary)]
    [stroke-width:1.5] [stroke-dasharray:5_4] opacity-0
    [animation:ling-visible_var(--ling-slide)_step-end_var(--ling-slide-start)]
    [.ling-pointer-motion[data-static]_&]:[animation-duration:260ms]`,
  tip: `absolute [top:-2px] [left:-2px] w-[21px] h-[21px] [transform-origin:2px_2px]
    bg-center bg-contain bg-no-repeat
    [filter:drop-shadow(0_1px_2px_var(--border))]
    data-[pressed]:[animation:ling-press_var(--down)_ease-out_var(--ling-press)_forwards,ling-release_170ms_ease-out_var(--ling-release)_forwards]
    data-[double]:[animation:ling-press_var(--down)_ease-out_var(--ling-press)_forwards,ling-release_var(--lift-duration)_ease-out_var(--lift)_forwards,ling-press_var(--second-down)_ease-out_var(--ling-press-again)_forwards,ling-release_170ms_ease-out_calc(var(--second)_+_var(--hold))_forwards]
    [.ling-pointer-motion[data-static]_&[data-pressed]]:[animation:ling-visible_200ms_step-end_var(--begin)]`,
  ripple: `ling-pointer-ripple absolute [top:-21px] [left:-21px] w-10.5 h-10.5
    [border:2px_solid_var(--primary)] box-border rounded-full  opacity-0
    [animation:ling-ripple_680ms_ease-out_var(--contact)] [.ling-pointer-ripple+&]:[animation-delay:var(--second)]
    [.ling-pointer-motion[data-static]_&]:[animation:ling-visible_200ms_step-end_var(--begin)]`,
}

export default styles
