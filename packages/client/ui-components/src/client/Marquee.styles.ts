/** Tailwind utilities for Marquee. */
const styles = {
  text: `ling-marquee-text block min-w-0 overflow-hidden text-ellipsis whitespace-nowrap data-[marquee]:text-clip
    data-[marquee]:[mask-image:linear-gradient(to_right,transparent,#000_12px,#000_calc(100%_-_12px),transparent)]
    data-[marquee]:[animation:dsh-marquee-arrive_0s_var(--dsh-marquee-duration)_forwards]
    motion-reduce:data-[marquee]:[mask-image:linear-gradient(to_right,transparent,#000_12px)]
    motion-reduce:data-[marquee]:animate-none`,
  travel: `[.ling-marquee-text[data-marquee]>&]:inline-block
    [.ling-marquee-text[data-marquee]>&]:[animation:dsh-marquee-travel_var(--dsh-marquee-duration)_linear_forwards]
    motion-reduce:[.ling-marquee-text[data-marquee]>&]:animate-none
    motion-reduce:[.ling-marquee-text[data-marquee]>&]:[transform:translateX(calc(-1_*_var(--dsh-marquee-range)))]`,
}

export default styles
