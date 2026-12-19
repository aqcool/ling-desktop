/**
 * The speaker control shared by the reply action row and the voice preference: a speaker while idle, four pulsing bars
 * from the click until sound, and a moving waveform while audio plays.
 */
import { TooltipContent, UiButton, TooltipTrigger, UiTooltip, IconSpeakerOutlineRegular, loopMotion } from '@deepseek-ai/dsh-client-ui-components/client'
import css from './ReadAloud.styles.ts'

const BARS = { loading: [0, 1, 2, 3], playing: [0, 1, 2, 3, 4] } as const

/** State, labels, and the one verb of the control. */
export interface ReadControlProps {
  /** Phase of the audio this control started; absent while idle. */
  readonly phase: 'loading' | 'playing' | undefined
  /** Name of the action that starts the audio. */
  readonly idleLabel: string
  /** Name of the action that stops it. */
  readonly busyLabel: string
  /** Whether the control refuses clicks. */
  readonly disabled?: boolean
  /** Start the audio, or stop it while it loads or plays. */
  readonly onToggle: () => void
}

/**
 * Render the control with the label of its next action as tooltip and accessible name.
 * @param props - phase, labels, and the toggle verb.
 * @returns the button.
 */
export function ReadControl({ phase, idleLabel, busyLabel, disabled, onToggle }: ReadControlProps) {
  const label = phase === undefined ? idleLabel : busyLabel
  return (
    <UiTooltip>
      <TooltipTrigger asChild>
        <UiButton variant="ghost" size="sm"
          type="button"
          className={css.action}
          aria-label={label}
          data-read-aloud={phase ?? 'idle'}
          data-action-ongoing={phase === undefined ? undefined : ''}
          disabled={disabled}
          onClick={onToggle}>
          {phase === undefined
            ? <IconSpeakerOutlineRegular />
            : <span className={css[phase]} aria-hidden="true">{BARS[phase].map(bar => <i key={bar} ref={wave[phase][bar]} />)}</span>}
        </UiButton>
      </TooltipTrigger>
      <TooltipContent side="bottom" portal={false}>{label}</TooltipContent>
    </UiTooltip>
  )
}

const wave = {
  loading: BARS.loading.map(i => loopMotion({ opacity: [0.3, 1, 0.3, 0.3] },
    { duration: 1, delay: i * 0.15, times: [0, 0.3, 0.6, 1], ease: 'easeInOut' })),
  playing: BARS.playing.map(i => loopMotion({ transform: ['scaleY(1)', 'scaleY(0.4)', 'scaleY(1)'] },
    { duration: 0.9, delay: i === 0 ? 0 : (i - 5) * 0.18, ease: 'easeInOut' })),
}
