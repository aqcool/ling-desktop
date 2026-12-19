import type { ComponentProps, ReactElement } from 'react'
import { Tooltip as ShadcnTooltip, TooltipContent, TooltipTrigger } from '../../src/client/components/ui/tooltip.tsx'
export { TooltipSuppression } from '../../src/client/useTooltipBehavior.ts'
export type TooltipSide = NonNullable<ComponentProps<typeof TooltipContent>['side']>
type TooltipLabel = string | (() => string)

/**
 * Attach a hover/focus tooltip to an anchor element.
 * @param props.label - bubble text, or a resolver evaluated only while visible; an empty string shows only shortcut keys.
 * @param props.shortcutKeys - effective key labels rendered as platform-formatted keycaps after optional text.
 * @param props.side - preferred placement (default 'right'); shadcn handles viewport collisions.
 * @param props.align - horizontal anchor-edge alignment for 'bottom'/'top' bubbles: 'end' pins
 * the bubble's right edge to the anchor's (for anchors beside other hover surfaces the centered
 * bubble would overlap); default 'center'. Horizontal placements ignore it.
 * @param props.portal - render the bubble under document.body, so an ancestor's clipping or its
 * stacking context (which confines the bubble's z-index to that context) cannot hide it.
 * @param props.delayMs - hover delay in milliseconds (default 0).
 * @param props.focusDelayMs - keyboard focus delay in milliseconds (default 0); blur, click,
 * mouse leave, disabling, and unmount cancel a pending show.
 * @param props.gap - anchor-to-bubble distance in pixels for 'bottom'/'top' bubbles (default 8);
 * horizontal placements use 10px, including after a flip.
 * @param props.disabled - suppress the bubble while true; the anchor renders identically so
 * toggling never remounts it (which would cut its CSS transitions).
 * @param props.maxWidth - bubble width cap in pixels, for labels long enough that the default
 * half-viewport cap would render a slab wider than the surface the anchor sits on; always bounded by viewport margins.
 * @param props.openOnClick - clicking or tapping also pins the bubble for reading; another click, Escape,
 * Tab, or an outside pointerdown dismisses it. Defaults to false for ordinary action tooltips.
 * @param props.onlyWhenClipped - show the bubble only when the anchor or an HTML element inside it
 * overflows horizontally, measured when the bubble is about to show; for labels that repeat
 * text an ellipsis may cut off. Defaults to false.
 * @param props.children - a single anchor element; its own ref (callback or object) is forwarded alongside the tooltip's.
 * @returns a shadcn tooltip with a caller-owned trigger and optional click pinning.
 */
export function Tooltip({ label, shortcutKeys, side = 'right', align = 'center', delayMs = 0, focusDelayMs = 0, gap = 8, disabled = false, portal = false, maxWidth, openOnClick = false, onlyWhenClipped = false, children }: { label: TooltipLabel; shortcutKeys?: readonly string[] | undefined; side?: TooltipSide; align?: 'center' | 'end'; delayMs?: number; focusDelayMs?: number; gap?: number; disabled?: boolean; portal?: boolean; maxWidth?: number; openOnClick?: boolean; onlyWhenClipped?: boolean; children: ReactElement }) {
  return (
    <ShadcnTooltip delayMs={delayMs} focusDelayMs={focusDelayMs} disabled={disabled}
      openOnClick={openOnClick} onlyWhenClipped={onlyWhenClipped}>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent portal={portal} side={side} align={align} gap={gap} maxWidth={maxWidth} shortcutKeys={shortcutKeys}>
        {label}
      </TooltipContent>
    </ShadcnTooltip>
  )
}
