/**
 * Visual body of the claimed command chip: the CommandChipNode's React face.
 * Pure display with the reference chip's treatment; the claim and its
 * lifecycle live on the node and the shell.
 */
import clsx from 'clsx'
import type { ReactNode } from 'react'

/** Shared inline reference treatment; hover does not change text metrics. */
export const COMPOSER_REFERENCE_CLASS = 'rounded-sm bg-transparent px-1 align-baseline leading-[inherit] text-primary [box-decoration-break:clone] [-webkit-box-decoration-break:clone] [@media(hover:hover)]:hover:bg-secondary [[data-composer-command][data-selected]>&]:bg-secondary'
export const COMPOSER_CHIP_CLASS = 'inline-flex max-w-[240px] select-none items-baseline gap-[3px] text-primary'
export const COMPOSER_CHIP_LABEL_CLASS = 'truncate'

/** Display inputs of the command chip. */
export interface CommandChipProps {
  /** Claimed token without its argument separator, e.g. `/goal`. */
  readonly token: string
}

/**
 * Render the claimed command chip.
 * @param props - the token to display.
 * @returns the chip body.
 */
export function CommandChip({ token }: CommandChipProps): ReactNode {
  return (
    <span className={clsx(COMPOSER_REFERENCE_CLASS, COMPOSER_CHIP_CLASS)}>
      <span className={COMPOSER_CHIP_LABEL_CLASS}>{token}</span>
    </span>
  )
}
