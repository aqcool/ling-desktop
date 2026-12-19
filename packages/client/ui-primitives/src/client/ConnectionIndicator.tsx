import { loopMotion } from './loopMotion.ts'
import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { IconCheckOutlineRegular, IconRefreshOutlineRegular } from './icons/index.tsx'
import { StateDot } from './StateDot.tsx'
import { cn } from './lib/utils.ts'

/** Visual state rendered by {@link ConnectionIndicator}. */
export type ConnectionIndicatorState =
  | 'disconnected'
  | 'connecting'
  | 'recovered'

const EXIT_MS = 150

/**
 * Render an inline connection-recovery control styled as a Kokonut-like status pill.
 */
export function ConnectionIndicator({
  state,
  disconnectedLabel,
  connectingLabel,
  recoveredLabel,
  reconnectActionLabel,
  restartActionLabel,
  onReconnect,
}: {
  state: ConnectionIndicatorState | undefined
  disconnectedLabel: string
  connectingLabel: string
  recoveredLabel: string
  reconnectActionLabel: string
  restartActionLabel: string
  onReconnect: () => void
}) {
  const [rendered, setRendered] = useState(state)
  const leaving = state === undefined && rendered !== undefined
  useEffect(() => {
    if (state !== undefined) {
      setRendered(state)
      return
    }
    if (rendered === undefined) return
    const timeout = window.setTimeout(() => { setRendered(undefined) }, EXIT_MS)
    return () => { window.clearTimeout(timeout) }
  }, [state, rendered])

  if (rendered === undefined) return null

  const baseClasses = 'inline-flex h-7 items-center gap-1.5 rounded-full border-0 px-3 text-xs leading-4.5 font-medium transition-opacity duration-150'

  if (rendered === 'recovered') {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: leaving ? 0 : 1, scale: 1 }}
        transition={{ duration: 0.15 }}
        className={cn(
          baseClasses,
          'bg-[color-mix(in_srgb,var(--color-green-500)_12%,transparent)] text-green-500',
        )}
        role="status"
        aria-label={recoveredLabel}
      >
        <span className="inline-flex size-3.5 shrink-0 items-center justify-center" aria-hidden="true">
          <IconCheckOutlineRegular size={14} />
        </span>
        <span>{recoveredLabel}</span>
      </motion.div>
    )
  }

  const connecting = rendered === 'connecting'
  return (
    <motion.button
      type="button"
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: leaving ? 0 : 1, scale: 1 }}
      transition={{ duration: 0.15 }}
      className={cn(
        baseClasses,
        'cursor-pointer bg-[color-mix(in_srgb,var(--color-amber-500)_12%,transparent)] text-amber-500 hover:bg-[color-mix(in_srgb,var(--color-amber-500)_18%,transparent)]',
      )}
      data-phase={rendered}
      aria-label={connecting ? restartActionLabel : reconnectActionLabel}
      onClick={onReconnect}
    >
      <span className="inline-flex size-3.5 shrink-0 items-center justify-center" aria-hidden="true">
        {connecting
          ? <StateDot state="ongoing" />
          : <IconRefreshOutlineRegular size={14} />}
      </span>
      <span>
        {connecting
          ? (
            <>
              {connectingLabel}
              <span className="inline-flex tracking-tight" aria-hidden="true">
                {dots.map((ref, index) => <span key={index} ref={ref}>.</span>)}
              </span>
            </>
          )
          : disconnectedLabel}
      </span>
    </motion.button>
  )
}

const dots = [0, 0.16, 0.32].map(delay => loopMotion({ opacity: [1, 0.5, 1] }, { duration: 2, delay }))
