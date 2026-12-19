// TrajectoryTurnHeader: sticky per-turn bar with Input/Output/Think/Time labels.

import type { TrajectoryKey, TrajectoryTranslate } from './locales.ts'

const COLUMN_LABEL_KEYS: readonly TrajectoryKey[] = [
  'column.input', 'column.output', 'column.think', 'column.time',
]

export interface TrajectoryTurnHeaderProps {
  /** 1-based turn index shown as `Turn N`. */
  turn: number
  /** Trajectory locale seat. */
  t: TrajectoryTranslate
}

/**
 * Render the sticky turn header row.
 * @param props.turn - turn index.
 * @returns the sticky header element.
 */
export function TrajectoryTurnHeader({ turn, t }: TrajectoryTurnHeaderProps) {
  return (
    <div className="box-border sticky top-0 z-[1] h-11 w-full bg-secondary">
      <div className="box-border mx-auto flex h-full w-full max-w-[880px] items-center justify-between px-4">
        <span className="flex-none text-sm font-medium font-sans text-foreground">{t('turn.label', { turn })}</span>
        <div className="mr-2 flex w-80 flex-none items-center gap-3" aria-hidden="true">
          {COLUMN_LABEL_KEYS.map(key => (
            <span key={key} className="w-[71px] flex-none text-left text-sm font-normal font-sans text-muted-foreground">{t(key)}</span>
          ))}
        </div>
      </div>
    </div>
  )
}
