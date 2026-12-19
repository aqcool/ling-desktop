/**
 * Visual body of one inline reference chip: the DecoratorNode's React
 * face. Pure display — identity, invalidation, and lifecycle live on the
 * ReferenceChipNode; this component renders whatever the node carries.
 */
import clsx from 'clsx'
import type { ReactNode } from 'react'
import { ReferenceIconRegular } from '@deepseek-ai/dsh-client-ui-components/client'
import type { ReferenceIconKind } from '@deepseek-ai/dsh-client-ui-components/client'
import { COMPOSER_CHIP_CLASS, COMPOSER_CHIP_LABEL_CLASS, COMPOSER_REFERENCE_CLASS } from './CommandChip.tsx'

/** Display inputs of one chip (the node's cached owner projections). */
export interface ReferenceChipProps {
  readonly label: string
  /** Domain glyph; absent renders the trigger marker instead of an icon. */
  readonly appearance?: ReferenceIconKind | undefined
  /** Owner-resolution failure styling bit. */
  readonly invalid: boolean
}

/**
 * Render one inline reference chip.
 * @param props - label, optional domain glyph, and the invalid bit.
 * @returns the chip body (icon + truncating label).
 */
export function ReferenceChip({ label, appearance, invalid }: ReferenceChipProps): ReactNode {
  return (
    <span className={clsx(COMPOSER_REFERENCE_CLASS, COMPOSER_CHIP_CLASS, appearance === 'file' && !invalid && 'cursor-pointer', invalid && 'text-destructive line-through opacity-70')} title={label}>
      {appearance === undefined
        ? <span className="flex-none font-medium" aria-hidden>@</span>
        : <ReferenceIconRegular kind={appearance} size={14} className="flex-none self-center" />}
      <span className={COMPOSER_CHIP_LABEL_CLASS}>{label}</span>
    </span>
  )
}
