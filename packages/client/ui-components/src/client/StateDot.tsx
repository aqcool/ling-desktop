import clsx from 'clsx'
import type { CSSProperties } from 'react'
import css from './StateDot.styles.ts'
import { loopMotion } from './loopMotion.ts'
import { IconCheckOutlineRegular } from './icons/index.tsx'

/**
 * State semantic: green done / amber user-attention / tertiary-grey loading /
 * red error / neutral-grey idle for a tracked subject with nothing in progress.
 */
export type StateDotState = 'done' | 'warning' | 'ongoing' | 'error' | 'idle'

/**
 * Render the ongoing loader: a static track behind one arc that turns once per
 * 1.5 seconds while both of its ends breathe.
 *
 * The rotor and both arcs share the document clock.
 * @param props.edge - outer diameter in px.
 * @param props.className - extra class for layout placement.
 * @returns the loader, which is `aria-hidden`.
 */
function OngoingLoader({ edge, className }: { edge: number; className?: string | undefined }) {
  // The loader's stroke and its inset keep the spinner SVG's 24-unit
  // proportions, where the stroke is 2 and the ring's outer edge 10.5.
  const spinnerStyle = {
    width: edge,
    height: edge,
    '--dsh-state-dot-stroke': `${edge / 12}px`,
    '--dsh-state-dot-inset': `${edge / 16}px`,
  } as CSSProperties
  return (
    <span
      className={clsx(css.spinner, className)}
      data-state="ongoing"
      style={spinnerStyle}
      aria-hidden="true"
    >
      <span className={css.spinnerTrack} />
      <span ref={rotate} className={css.spinnerRotor}>
        <span className={css.spinnerClip} data-side="left"><span ref={leftArc} className={css.spinnerArc} /></span>
        <span className={css.spinnerClip} data-side="right"><span ref={rightArc} className={css.spinnerArc} /></span>
      </span>
    </span>
  )
}

/**
 * Render a state dot.
 * @param props.state - which of `done`, `warning`, `ongoing`, `error`, or `idle` to show.
 * @param props.size - outer diameter in px; defaults to 14 for ongoing and 10 for solid states.
 * @param props.className - extra class for layout placement.
 * @param props.appearance - compact dot by default; step uses a filled check or hollow pending circle.
 * @returns the dot element (aria-hidden; pair with text for accessibility).
 */
export function StateDot({ state, size, className, appearance = 'dot' }: {
  state: StateDotState
  size?: number | undefined
  className?: string | undefined
  appearance?: 'dot' | 'step'
}) {
  const edge = size ?? (state === 'ongoing' ? 14 : 10)
  if (state === 'ongoing') return <OngoingLoader edge={edge} className={className} />
  return (
    <span
      className={clsx(appearance === 'step' ? css.step : css.dot, className)}
      data-state={state}
      style={{ width: edge, height: edge }}
      aria-hidden="true"
    >{appearance === 'step' && state === 'done' && <IconCheckOutlineRegular size={edge - 2} />}</span>
  )
}

const rotate = loopMotion({ transform: ['rotate(0deg)', 'rotate(360deg)'] }, { duration: 1.5, ease: 'linear' }, true)
const breathe = (sign: number) => loopMotion({
  transform: [99, 62.5, 99].map(angle => `rotate(${sign * angle}deg)`),
}, { duration: 1.5, ease: 'easeInOut' }, true)
const leftArc = breathe(1)
const rightArc = breathe(-1)
