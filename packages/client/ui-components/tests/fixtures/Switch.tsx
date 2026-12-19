// Switch: thin adapter over standard shadcn/ui Radix Switch.

import { Switch as ShadcnSwitch } from '../../src/client/components/ui/switch.tsx'

/**
 * Render a standard shadcn/ui toggle switch.
 * @param props.checked - the current state; the control is fully controlled.
 * @param props.onChange - called with the state the click asks for.
 * @param props.label - localized accessible name, owned by the render site.
 * @param props.disabled - whether the control refuses input.
 * @param props.title - localized hover text.
 * @param props.className - extra class for layout placement.
 * @param props.autoFocus - whether the control takes focus when it mounts enabled.
 * @param props.describedBy - id of the element that describes the control.
 * @returns the switch element.
 */
export function Switch({ checked, onChange, label, disabled = false, title, className, autoFocus, describedBy }: {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
  disabled?: boolean
  title?: string | undefined
  className?: string | undefined
  autoFocus?: boolean
  describedBy?: string | undefined
}) {
  return (
    <ShadcnSwitch
      checked={checked}
      onCheckedChange={onChange}
      aria-label={label}
      aria-describedby={describedBy}
      title={title}
      disabled={disabled}
      autoFocus={autoFocus}
      className={className}
    />
  )
}
