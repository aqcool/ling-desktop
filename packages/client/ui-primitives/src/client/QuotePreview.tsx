/** Shared compact presentation for draft and sent text quotes. */

import { useCallback } from 'react'
import { Button as UiButton } from './components/ui/button.tsx'
import type { JSX, MouseEvent as ReactMouseEvent } from 'react'
import { IconCloseOutlineRegular } from './icons/index.tsx'
import { HoverCard } from './HoverCard.tsx'

function QuoteMarkIcon({ className }: { readonly className?: string | undefined }) {
  return (
    <svg width={16} height={16} className={className} viewBox="0 0 16 16" fill="none" aria-hidden>
      <g transform="translate(6.8 2.4)">
        <path d="M2.8125 0.583008L3.2002 1.16602C2.43912 1.6713 1.88491 2.41238 1.60547 3.25684H2.98926V6.70605H0V4.52148C1.96593e-05 2.70313 0.9109 1.00575 2.42578 0L2.8125 0.583008Z" fill="currentColor" />
        <path d="M7.50781 0.583008L7.89551 1.16602C7.13443 1.6713 6.58022 2.41238 6.30078 3.25684H7.68457V6.70605H4.69531V4.52148C4.69533 2.70313 5.60621 1.00575 7.12109 0L7.50781 0.583008Z" fill="currentColor" />
      </g>
    </svg>
  )
}

/** Optional whole-quote removal control supplied by an editable owner. */
export interface QuotePreviewRemoval {
  readonly label: string
  readonly onRemove: () => void
}

/** Owner-supplied readable form of a quote whose exact text is long structured content. */
export interface QuoteSummary {
  readonly label: string
  readonly title: string
  readonly detail?: string | undefined
  readonly body: string
}

/** Presentation inputs for one compact quote excerpt. */
export interface QuotePreviewProps {
  readonly text: string
  readonly summary?: QuoteSummary | undefined
  readonly removal?: QuotePreviewRemoval | undefined
}

/**
 * Render one width-capped quote preview shared by editable drafts and sent messages.
 */
export function QuotePreview({ text, summary, removal }: QuotePreviewProps): JSX.Element {
  const remove = useCallback((event: ReactMouseEvent<HTMLButtonElement>): void => {
    event.preventDefault()
    event.stopPropagation()
    removal?.onRemove()
  }, [removal])
  const buttonHandlers = {
    onPointerDown: (event) => { event.preventDefault(); event.stopPropagation() },
    onKeyDown: (event) => { event.stopPropagation() },
  } satisfies React.ComponentProps<typeof UiButton>
  const preview = (
    <span
      className="group/quote inline-flex max-w-[260px] items-center gap-1.5 rounded-lg border border-border/70 bg-muted/60 px-2 py-1 text-xs leading-4 text-muted-foreground align-middle"
      data-quote-preview=""
      data-removable={removal === undefined ? undefined : ''}
    >
      {removal === undefined
        ? (
          <span className="inline-flex size-4 shrink-0 items-center justify-center text-muted-foreground" aria-hidden>
            <QuoteMarkIcon />
          </span>
        )
        : (
          <UiButton variant="ghost" size="icon-xs"
            type="button"
            className="relative inline-flex shrink-0 items-center justify-center"
            aria-label={removal.label}
            {...buttonHandlers}
            onClick={remove}
          >
            <QuoteMarkIcon className="transition-opacity group-hover/quote:opacity-0" />
            <IconCloseOutlineRegular size={12} className="absolute opacity-0 transition-opacity group-hover/quote:opacity-100" />
          </UiButton>
        )}
      <span className="min-w-0 truncate" data-quote-preview-text="">
        {summary === undefined ? text : (
          <>
            <span aria-hidden="true" className="font-medium text-foreground">{summary.label}</span>
            <span className="sr-only">{summary.detail === undefined ? summary.title : `${summary.title} ${summary.detail}`}</span>
            {' '}<span className="text-muted-foreground">{summary.body}</span>
          </>
        )}
      </span>
    </span>
  )
  return (
    <HoverCard
      inline
      grouped
      fitContent
      openDelayMs={0}
      anchor={preview}
      content={summary === undefined
        ? <span className="block max-h-[240px] max-w-[360px] overflow-y-auto text-xs leading-4.5 break-words whitespace-pre-wrap" data-quote-popover="" aria-hidden="true">{text}</span>
        : (
          <span className="flex max-h-[240px] max-w-[360px] flex-col gap-1 overflow-y-auto text-xs leading-4.5" data-quote-popover="" aria-hidden="true">
            <span className="font-medium">{summary.title}</span>
            {summary.detail !== undefined && <span className="text-xs opacity-75">{summary.detail}</span>}
            <span className="break-words whitespace-pre-wrap">{summary.body}</span>
          </span>
        )}
    />
  )
}
