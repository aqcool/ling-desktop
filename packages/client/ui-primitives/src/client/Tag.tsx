// Tag: thin adapter over standard shadcn/ui Badge preserving DSH's TagTone API.

import type { ReactNode } from 'react'
import { Badge } from './components/ui/badge.tsx'
import { cn } from './lib/utils.ts'

/** Palette selector; each tone names one shipped appearance. */
export type TagTone =
  | 'outline'
  | 'solid'
  | 'neutral'
  | 'quiet'
  | 'success'
  | 'info'
  | 'warning'
  | 'danger'

const VARIANT_MAP = {
  outline: 'outline',
  solid: 'default',
  neutral: 'secondary',
  quiet: 'ghost',
  success: 'secondary',
  info: 'secondary',
  warning: 'secondary',
  danger: 'destructive',
} as const

const STATUS_TONE_CLASSES: Partial<Record<TagTone, string>> = {
  success: 'bg-[color-mix(in_srgb,var(--color-green-500)_10%,transparent)] text-green-500',
  info: 'bg-[color-mix(in_srgb,var(--primary)_10%,transparent)] text-primary',
  warning: 'bg-[color-mix(in_srgb,var(--color-amber-500)_12%,transparent)] text-amber-500',
}

/**
 * Render a standard shadcn/ui badge.
 * @param props.tone - which palette to use (default `outline`).
 * @param props.className - extra class for layout placement.
 * @param props.children - the localized label, owned by the render site.
 * @returns the tag element.
 */
export function Tag({ tone = 'outline', className, children }: {
  tone?: TagTone
  className?: string | undefined
  children?: ReactNode
}) {
  return (
    <Badge
      variant={VARIANT_MAP[tone]}
      data-tone={tone}
      className={cn(STATUS_TONE_CLASSES[tone], className)}
    >
      {children}
    </Badge>
  )
}
