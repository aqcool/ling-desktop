// The marker stays at the checkpoint position and opens the associated summary.

import { memo, useEffect, useRef, useState } from 'react'
import { TooltipContent, TooltipTrigger, UiTooltip, UiButton, IconApiOutlineRegular, IconChevronRightOutlineRegular } from '@deepseek-ai/dsh-client-ui-components/client'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { ChatViewSlotProps } from '../contract/slots.ts'
import type { CompactionSummaryNode } from '../contract/snapshot.ts'

const COMPACTION_BUTTON_CLASS = 'group flex h-6 w-full min-w-0 items-center justify-start p-0 text-left font-normal duration-100 ease-out motion-reduce:transition-none'
const COMPACTION_LEADING_CLASS = 'mr-1.5 inline-grid size-4 flex-none place-items-center text-inherit [&_svg]:size-3.5'
const COMPACTION_CONTEXT_ICON_CLASS = 'col-start-1 row-start-1 inline-flex items-center justify-center group-not-disabled:group-focus-visible:opacity-0 [@media(hover:hover)]:group-not-disabled:group-hover:opacity-0'
const COMPACTION_OPEN_ICON_CLASS = 'col-start-1 row-start-1 inline-flex items-center justify-center opacity-0 group-not-disabled:group-focus-visible:opacity-100 [@media(hover:hover)]:group-not-disabled:group-hover:opacity-100'
const COMPACTION_TITLE_CLASS = 'flex-none text-[length:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))] leading-normal text-inherit'
const COMPACTION_SEP_CLASS = 'mx-2 size-0.5 flex-none rounded-xs bg-muted-foreground'
const COMPACTION_SUMMARY_CLASS = 'min-w-0 flex-auto truncate text-[length:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))] leading-normal text-inherit'

/** Session-bound checkpoint navigation for manual and automatic compaction rows. */
export interface CompactionRowInjected {
  hooks: { compactionPreview: ObservableSnapshot<boolean> }
  openCompaction: (seq: number, signal: AbortSignal) => Promise<string | null>
}

interface CompactionItemProps {
  openCompaction: CompactionRowInjected['openCompaction'] | undefined
  node: CompactionSummaryNode
  /** Optional command title for a manual compaction folded into this marker. */
  title?: string
  /** Command settlement text used when structured compaction counts are unavailable. */
  fallbackSummary?: string | null
  /** The owning view's locale seat. */
  t: ChatViewSlotProps['t']
}

/**
 * Renders the model-history compaction marker.
 * @param props - the marker node off the snapshot cache and the Sidebar opener.
 * @returns the marker row; disabled while no Sidebar tab type opens checkpoints.
 */
export const CompactionItem = memo(function CompactionItem({
  node,
  openCompaction,
  title,
  fallbackSummary,
  t,
}: CompactionItemProps) {
  const summarySeq = node.summaryEventSeq
  const available = openCompaction !== undefined && summarySeq !== null
  const pending = useRef<AbortController | null>(null)
  const [opening, setOpening] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  useEffect(() => {
    pending.current = null
    setOpening(false)
    setFailure(null)
    return () => { pending.current?.abort() }
  }, [node.seq, summarySeq, openCompaction])
  const open = async (): Promise<void> => {
    if (!available || pending.current !== null) return
    const controller = new AbortController()
    pending.current = controller
    setOpening(true)
    setFailure(null)
    try {
      const result = await openCompaction(summarySeq, controller.signal)
      if (!controller.signal.aborted) setFailure(result)
    } catch (error) {
      if (!controller.signal.aborted) setFailure(error instanceof Error ? error.message : String(error))
    } finally {
      if (pending.current === controller) pending.current = null
      if (!controller.signal.aborted) setOpening(false)
    }
  }
  const summary = node.shadowedItemCount !== null && node.shadowedTokenCount !== null
    ? t('message.compaction.completed', {
      items: node.shadowedItemCount,
      tokens: node.shadowedTokenCount,
    })
    : fallbackSummary ?? t('message.compaction.landed')
  const action = t('message.compaction.open')
  const buttonHandlers = { onClick: () => { void open() } }
  return (
    <div className="py-0.5">
      <UiTooltip delayMs={200} disabled={!available}>
        <TooltipTrigger asChild>
          <UiButton variant="ghost" size="sm"
            type="button"
            className={COMPACTION_BUTTON_CLASS}
            disabled={!available || opening}
            aria-busy={opening}
            data-compaction-seq={node.seq}
            {...buttonHandlers}
          >
            <span className={COMPACTION_LEADING_CLASS} aria-hidden>
              <span className={COMPACTION_CONTEXT_ICON_CLASS} data-compaction-icon="context">
                <IconApiOutlineRegular />
              </span>
              <span className={COMPACTION_OPEN_ICON_CLASS} data-compaction-icon="open">
                <IconChevronRightOutlineRegular />
              </span>
            </span>
            <span className={COMPACTION_TITLE_CLASS}>{title ?? t('message.compaction')}</span>
            <span className={COMPACTION_SEP_CLASS} aria-hidden />
            <span className={COMPACTION_SUMMARY_CLASS}>{summary}</span>
            {available && <span className="sr-only">{action}</span>}
          </UiButton>
        </TooltipTrigger>
        <TooltipContent side="top" portal>{action}</TooltipContent>
      </UiTooltip>
      {failure !== null && <p role="alert">{failure}</p>}
    </div>
  )
})
