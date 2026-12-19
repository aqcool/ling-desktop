/** Refresh glyph that turns while a refresh runs. */

import { useEffect, useRef, type ReactNode } from 'react'
import { IconRefreshOutlineRegular, animateMotion } from '@deepseek-ai/dsh-client-ui-primitives/client'

/** Props of the refresh glyph. */
export interface RefreshGlyphProps {
  /** Whether the refresh runs. */
  readonly busy: boolean
  /** Glyph size in pixels. */
  readonly size: number
}

/**
 * Render the refresh glyph. It turns while `busy` and, once `busy` ends,
 * completes the turn under way, so a quick refresh still shows a whole turn
 * and the glyph stops upright. Under reduced motion it dims and returns instead of turning.
 * @param props - whether the refresh runs, and the glyph size.
 * @returns the glyph.
 */
export function RefreshGlyph({ busy, size }: RefreshGlyphProps): ReactNode {
  const ref = useRef<HTMLSpanElement>(null)
  const running = useRef(busy)
  running.current = busy
  const turn = useRef<ReturnType<typeof animateMotion> | undefined>(undefined)
  useEffect(() => {
    const target = ref.current
    if (!target || !busy || turn.current || typeof target.animate !== 'function') return
    const start = (): void => {
      if (target.ownerDocument.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches) return
      turn.current = animateMotion(target, { transform: ['rotate(0deg)', 'rotate(360deg)'] }, {
        duration: 1, ease: 'linear', onComplete() {
          turn.current = undefined
          if (running.current) start()
        },
      })
    }
    start()
  }, [busy])
  useEffect(() => () => { turn.current?.cancel(); turn.current = undefined }, [])
  return (
    <span ref={ref} className="inline-flex motion-reduce:data-[turning]:opacity-50" data-turning={busy ? '' : undefined}>
      <IconRefreshOutlineRegular size={size} />
    </span>
  )
}
