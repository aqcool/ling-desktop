import { animate } from 'motion/mini'

type Frames = Parameters<typeof animate>[1]
type Timing = NonNullable<Parameters<typeof animate>[2]>

/**
 * Run a repeating Motion animation while its target is mounted and motion is allowed.
 * @param frames - Keyframes for one cycle.
 * @param timing - Motion timing in seconds.
 * @param synchronized - Align newly mounted indicators to the document clock.
 * @returns A React 19 ref callback, also usable on an imperative element with explicit cleanup.
 */
export function loopMotion(frames: Frames, timing: Timing, synchronized = false) {
  return (element: Element | null): (() => void) | undefined => {
    if (!element || typeof element.animate !== 'function') return
    const reduced = element.ownerDocument.defaultView?.matchMedia('(prefers-reduced-motion: reduce)')
    let animation: ReturnType<typeof animate> | undefined
    const sync = (): void => {
      animation?.cancel()
      animation = reduced?.matches ? undefined : animate(element, frames, { ...timing, repeat: Infinity })
      const now = element.ownerDocument.timeline.currentTime
      if (synchronized && animation && typeof now === 'number') animation.time = now / 1000
    }
    sync()
    reduced?.addEventListener('change', sync)
    return () => {
      reduced?.removeEventListener('change', sync)
      animation?.cancel()
    }
  }
}

/** Standard busy glyph. */
export const spinMotion = loopMotion({ transform: ['rotate(0deg)', 'rotate(360deg)'] }, { duration: 1, ease: 'linear' })

/** Soft loading placeholder. */
export const pulseMotion = loopMotion({ opacity: [1, 0.5, 1] }, { duration: 2, ease: 'easeInOut' })
