import { memo, useCallback, useMemo, useState } from 'react'
import type { ChatViewSlotProps } from '../contract/slots.ts'
import { DisclosureRow, IconApiOutlineRegular, TextShimmer } from '@deepseek-ai/dsh-client-ui-primitives/client'

type CommandRowState = 'running' | 'ok' | 'error'

const COMMAND_ICON = <IconApiOutlineRegular size={14} />

interface CommandStatusRowProps {
  title: string
  state: CommandRowState
  summary: string
  body: string | null
  t: ChatViewSlotProps['t']
}

/** Render a running or settled status with optional multiline details.
 * @param props - localized labels, status, and expandable content.
 * @returns the status row.
 */
export const CommandStatusRow = memo(function CommandStatusRow({ title, state, summary, body, t }: CommandStatusRowProps) {
  const [expanded, setExpanded] = useState(false)
  const running = state === 'running'
  const open = expanded && body !== null
  const toggle = useCallback(() => { setExpanded(value => !value) }, [])
  const collapsedContent = useMemo(() => (
    <>
      <span className="mx-1 size-1 shrink-0 rounded-full bg-current opacity-40" data-shimmer-decoration aria-hidden />
      <span className="min-w-0 truncate text-sm text-muted-foreground data-[error]:text-destructive" data-error={state === 'error' || undefined}>
        <TextShimmer>{summary}</TextShimmer>
      </span>
    </>
  ), [state, summary])
  const content = useMemo(() => open
    ? <pre className="m-0 overflow-x-auto whitespace-pre-wrap rounded-xl bg-muted/50 px-3 py-2 font-mono text-xs leading-relaxed text-foreground data-[error]:text-destructive" data-error={state === 'error' || undefined}>{body}</pre>
    : undefined, [body, open, state])
  return (
    <div className="my-1" data-variant="others" data-state={state}>
      {state === 'running' && <span className="sr-only">{t('row.running')}</span>}
      {state === 'error' && <span className="sr-only">{t('row.failed')}</span>}
      <DisclosureRow
        leadingClassName="text-muted-foreground"
        titleClassName="font-medium text-foreground"
        icon={COMMAND_ICON}
        title={title}
        running={running}
        open={open}
        expandable={body !== null}
        expandOnRowClick
        keepContentWhenOpen
        onToggle={toggle}
        collapsedContent={collapsedContent}
      >
        {content}
      </DisclosureRow>
    </div>
  )
})
