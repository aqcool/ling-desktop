// TrajectoryTurn: sticky Turn header plus the padded Message/Step body.

import type { ReactNode } from 'react'
import { TrajectoryTurnHeader } from './TrajectoryTurnHeader.tsx'
import type { TrajectoryTranslate } from './locales.ts'

export interface TrajectoryTurnProps {
  /** 1-based turn index for the sticky header. */
  turn: number
  /** Message / Step headers and TrajectoryCell rows. */
  children?: ReactNode
  /** Trajectory locale seat. */
  t: TrajectoryTranslate
}

/**
 * Render one turn section (sticky header + body).
 * @param props - turn index and body children.
 * @returns the turn section element.
 */
export function TrajectoryTurn({ turn, children, t }: TrajectoryTurnProps) {
  return (
    <section className="w-full" data-turn={turn}>
      <TrajectoryTurnHeader turn={turn} t={t} />
      <div className="box-border mx-auto flex w-full max-w-[880px] flex-col gap-2.5 px-4 pt-2 pb-[22px]">{children}</div>
    </section>
  )
}
