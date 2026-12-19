/**
 * Visual body of the claimed command chip: the CommandChipNode's React face.
 * The claim and its lifecycle live on the node and the shell.
 */
import { UiButton, IconCloseOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ReactNode } from 'react'

/** Shared inline reference treatment; hover does not change text metrics. */
export const COMPOSER_REFERENCE_CLASS = 'rounded-md bg-muted px-1 align-baseline leading-[inherit] text-foreground [box-decoration-break:clone] hover:bg-accent'
export const COMPOSER_COMMAND_CLASS = 'rounded-lg bg-muted px-1.5 text-foreground [[data-composer-command][data-selected]>&]:bg-accent'
export const COMPOSER_CHIP_CLASS = 'inline-flex max-w-[240px] select-none items-baseline gap-[3px]'
export const COMPOSER_CHIP_LABEL_CLASS = 'truncate'

/** Display inputs of the command chip. */
export interface CommandChipProps {
  /** Claimed token without its argument separator, e.g. `/goal`. */
  readonly token: string
  readonly onRemove: () => void
}

/**
 * Render the claimed command chip.
 * @param props - the token to display.
 * @returns the chip body.
 */
export function CommandChip({ token, onRemove }: CommandChipProps): ReactNode {
  const handlers = { onMouseDown: (event: React.MouseEvent) => { event.preventDefault() }, onClick: onRemove }
  return (
    <span className={`${COMPOSER_COMMAND_CLASS} ${COMPOSER_CHIP_CLASS}`}>
      <span className={COMPOSER_CHIP_LABEL_CLASS}>{token}</span>
      <UiButton type="button" variant="ghost" size="icon-xs" aria-label={`× ${token}`}
        className="size-5 self-center rounded-full hover:bg-accent hover:text-inherit [[contenteditable=false][data-composer-input]_&]:hidden"
        {...handlers}>
        <IconCloseOutlineRegular size={12} />
      </UiButton>
    </span>
  )
}
