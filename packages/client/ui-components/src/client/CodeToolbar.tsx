/** Shared language, wrapping, and clipboard controls for code cards. */
import { Tooltip as UiTooltip, TooltipTrigger, TooltipContent } from './components/ui/tooltip.tsx'
import { Button as UiButton } from './components/ui/button.tsx'
import {
  IconCheckOutlineRegular, IconCopyOutlineRegular, IconNowrapFillRegular, IconWrapFillRegular,
} from './icons/index.tsx'

import { supportsHighlighting } from './markdown/highlight.ts'

/** Shared code-card outer frame classes (used by ReadBlock and DiffBlock). */
export const CODE_CARD_CLASS = 'relative my-[14px] overflow-hidden text-foreground bg-muted rounded-xl shadow-sm text-[length:var(--dsh-code-font-size,var(--text-xs))] leading-normal font-mono font-normal'

/** Shared code-card body padding and scroll classes. */
export const CODE_CARD_BODY_CLASS = 'pt-1.5 px-[22px] pb-5 text-[length:var(--dsh-code-font-size,var(--text-xs))] leading-normal font-mono font-normal overflow-x-auto'

const ACTION_BUTTON_CLASS = 'inline-flex items-center justify-center size-6 p-0'

/** Localized language fallback and wrapping actions supplied by the card owner. */
export interface CodeToolbarLabels {
  /** Title for an absent or unsupported language. */
  codeLabel: string
  /** Action that enables wrapping. */
  wrapLabel: string
  /** Action that preserves source columns with horizontal scrolling. */
  unwrapLabel: string
}

/** Display state and callbacks for a code card's toolbar. */
interface CodeToolbarProps {
  lang?: string | undefined
  title?: string | undefined
  status?: string | undefined
  labels: CodeToolbarLabels
  copyLabel: string
  copiedLabel: string
  copied: boolean
  wrapped: boolean
  onCopy?: (() => void) | undefined
  onWrap?: (() => void) | undefined
}

/**
 * Render a language label and keyboard-accessible icon actions with tooltips.
 * @param props - Localized labels, current state, and card-owned actions.
 * @returns The shared code-card header.
 */
export function CodeToolbar({ lang, title, status, labels, copyLabel, copiedLabel, copied, wrapped, onCopy, onWrap }: CodeToolbarProps) {
  const wrapLabel = wrapped ? labels.unwrapLabel : labels.wrapLabel
  const clipboardLabel = copied ? copiedLabel : copyLabel
  return (
    <div className="flex items-center justify-between gap-3 pt-2.5 pr-[18px] pb-2 pl-[22px] bg-[var(--dsl-code-block-background,var(--muted))] rounded-t-[inherit] text-muted-foreground text-xs font-normal font-sans" data-code-block-banner>
      <div className="flex items-baseline gap-3 min-w-0">
        <span className="text-muted-foreground flex-none [font-family:var(--font-mono)]">{supportsHighlighting(lang) ? lang : labels.codeLabel}</span>
        {title !== undefined && <span className="text-muted-foreground overflow-hidden text-ellipsis whitespace-nowrap" title={title}>{title}</span>}
      </div>
      <div className="flex items-center gap-1 flex-none">
        {status !== undefined && <span className="mr-2 text-muted-foreground whitespace-nowrap">{status}</span>}
        {onWrap !== undefined && <UiTooltip>
          <TooltipTrigger asChild>
            <UiButton variant="ghost" size="icon-sm" type="button" className={ACTION_BUTTON_CLASS} aria-label={labels.wrapLabel} aria-pressed={wrapped} onClick={onWrap}>
              {wrapped ? <IconNowrapFillRegular size={14} /> : <IconWrapFillRegular size={14} />}
            </UiButton>
          </TooltipTrigger>
          <TooltipContent side="top" portal>{wrapLabel}</TooltipContent>
        </UiTooltip>}
        {onCopy !== undefined && <UiTooltip>
          <TooltipTrigger asChild>
            <UiButton variant="ghost" size="icon-sm" type="button" className={ACTION_BUTTON_CLASS} aria-label={clipboardLabel} onClick={onCopy}>
              {copied ? <IconCheckOutlineRegular size={14} /> : <IconCopyOutlineRegular size={14} />}
            </UiButton>
          </TooltipTrigger>
          <TooltipContent side="top" portal>{clipboardLabel}</TooltipContent>
        </UiTooltip>}
      </div>
    </div>
  )
}
