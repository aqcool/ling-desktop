/** Shared user-message bubble with semantic theme colors. */
import type { ComponentPropsWithoutRef } from 'react'
import { cn } from './lib/utils.ts'

/** Native div attributes for user-authored message content. */
export type UserMessageBubbleProps = ComponentPropsWithoutRef<'div'>

/**
 * Render user-style message content without row placement or actions.
 */
export function UserMessageBubble({ className, ...props }: UserMessageBubbleProps) {
  return (
    <div
      {...props}
      className={cn(
        'rounded-lg bg-muted px-3.5 py-2 text-sm leading-relaxed break-words whitespace-pre-wrap text-foreground',
        className,
      )}
    />
  )
}
