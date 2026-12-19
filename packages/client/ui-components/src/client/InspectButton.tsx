import { Button } from './components/ui/button.tsx'
import clsx from 'clsx'
import { IconInspectOutlineRegular } from './icons/index.tsx'

/** Props of {@link InspectButton}. */
export interface InspectButtonProps {
  /** Localized action label. */
  label: string
  /** Open the owning row's inspector record. */
  onClick: () => void
  /** Placement class from the owning row. */
  className?: string | undefined
}

/**
 * Render the in-flow pill that opens a process row's inspector record. It
 * stays hidden until a `[data-inspect-scope]` ancestor is hovered or
 * the button has keyboard focus; touch-only devices always show it.
 * @param props - Label, action and placement class.
 * @returns the inspect button.
 */
export function InspectButton({ label, onClick, className }: InspectButtonProps) {
  return (
    <Button variant="ghost" size="xs" type="button"
      className={clsx('self-start opacity-0 focus-visible:opacity-100 [[data-inspect-scope]:hover_&]:opacity-100 [@media(hover:none)]:opacity-100', className)}
      onClick={onClick}
    >
      <IconInspectOutlineRegular />
      {label}
    </Button>
  )
}
