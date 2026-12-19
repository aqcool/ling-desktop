/**
 * The details of one Session panel row, shown in the row's HoverCard. The
 * plugin offers it as the `conversation.session.panel.details` Component
 * Factory, so the rows of every section describe themselves alike.
 */
import type { ReactNode } from 'react'
import { IconClockOutlineRegular, IconDatabaseOutlineRegular, StateDot } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PanelDetailsFact, PanelDetailsProps } from './slots.ts'

const factIcons = {
  tokens: IconDatabaseOutlineRegular,
  duration: IconClockOutlineRegular,
} satisfies Record<PanelDetailsFact['kind'], typeof IconClockOutlineRegular>

/**
 * Internal props allowing `ActivitySection` to pass its rendered status glyph
 * and optional custom body without widening the public Factory contract.
 */
export interface PanelDetailsRenderProps extends PanelDetailsProps {
  readonly statusIcon?: ReactNode | undefined
  readonly body?: ReactNode | undefined
}

/**
 * Render a row's details on the theme-following HoverCard surface:
 * title, state (icon, label, and optional time), description lines, optional
 * custom body, and optional usage measures. Absent or empty parts render nothing.
 * @param props - title, state, description lines, usage measures, and optional internal status glyph and body.
 * @returns the card body.
 */
export function PanelDetails({
  title, status, lines = [], facts = [], statusIcon, body,
}: PanelDetailsRenderProps): ReactNode {
  const leadingIcon = statusIcon ?? (status?.state === undefined ? undefined : <StateDot state={status.state} />)
  return (
    <div className="flex flex-col gap-1.5 text-sm leading-relaxed text-foreground" data-session-panel-details="">
      {title !== undefined && <div className="font-medium text-foreground">{title}</div>}
      {status !== undefined && (
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground" data-panel-details-status="">
          {leadingIcon !== undefined && <span className="inline-flex shrink-0 items-center justify-center" aria-hidden="true">{leadingIcon}</span>}
          <span>{status.label}</span>
          {status.time !== undefined && status.time !== '' && (
            <>
              <span className="opacity-50" aria-hidden="true">·</span>
              <span className="tabular-nums">{status.time}</span>
            </>
          )}
        </div>
      )}
      {lines.map((line, index) => <div key={index} className="text-xs text-muted-foreground">{line}</div>)}
      {body !== undefined && <div className="mt-0.5">{body}</div>}
      {facts.length > 0 && (
        <div className="mt-1 flex flex-wrap items-center gap-2.5 border-t border-border/60 pt-1.5 text-xs text-muted-foreground">
          {facts.map((fact) => {
            const Icon = factIcons[fact.kind]
            return (
              <span key={fact.kind} className="inline-flex items-center gap-1 tabular-nums" data-fact={fact.kind}>
                <span className="inline-flex size-3.5 shrink-0 items-center justify-center opacity-75" aria-hidden="true"><Icon /></span>
                {fact.label}
              </span>
            )
          })}
        </div>
      )}
    </div>
  )
}
