import React from 'react';
import { subscribeClockTick } from '@/hooks/useDurationTicker';
import { ClockPausedContext } from '@/hooks/clockPausedContext';
import type { Palette } from '@/stores/useActivityVisuals';

export const colors: Record<Palette, string[]> = {
  gemini: ['#5686ff', '#9365ec', '#ed474f', '#ff891c', '#ffbf28', '#49b886'],
  aurora: ['#b85aff', '#6b67ff', '#339dff', '#17d9ce', '#65df9d'],
  rainbow: ['#ef476f', '#ffa33f', '#ffd342', '#32c575', '#38abec', '#665bff', '#c567f0'],
  neon: ['#ff2dac', '#c139ff', '#6a43ff', '#008dff', '#1bd3ff'],
  accent: ['currentColor', 'currentColor'],
};

// One shared tick for visible effects. Reduced motion draws just the first frame.
export function useAnimation<T extends HTMLElement>(ref: React.RefObject<T | null>, draw: (element: T, now: number, still: boolean) => void) {
  const paused = React.useContext(ClockPausedContext);
  React.useEffect(() => {
    const node = ref.current;
    if (!node || paused) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    let visible = false;
    let stop: (() => void) | undefined;
    const sync = () => {
      stop?.();
      stop = undefined;
      if (!visible || document.hidden) return;
      if (reduce.matches || !document.hasFocus()) draw(node, Date.now(), true);
      else stop = subscribeClockTick((now) => draw(node, now, false));
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer.observe(node);
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('focus', sync);
    window.addEventListener('blur', sync);
    reduce.addEventListener('change', sync);
    return () => {
      observer.disconnect();
      stop?.();
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('focus', sync);
      window.removeEventListener('blur', sync);
      reduce.removeEventListener('change', sync);
    };
  }, [ref, paused, draw]);
}
