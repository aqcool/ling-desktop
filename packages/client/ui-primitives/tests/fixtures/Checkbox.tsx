import { useCallback } from 'react'
import { Checkbox as CheckboxControl } from '../../src/client/components/ui/checkbox.tsx'
import { Label } from '../../src/client/components/ui/label.tsx'
import { cn } from '../../src/client/lib/utils.ts'

/**
 * Render a labeled checkbox with keyboard and form semantics.
 * @param props.checked - current checked state.
 * @param props.onChange - receives the requested checked state.
 * @param props.label - localized visible and accessible label.
 * @param props.disabled - whether the control refuses changes.
 * @param props.title - optional localized hover text.
 * @param props.className - extra class for the label's placement.
 * @param props.modalAutofocus - designate the control for the owning Modal's initial focus without React autoFocus.
 * @param props.indeterminate - show the mixed state of a group toggle whose members are partly checked; native
 * semantics expose it as `mixed` to assistive technology.
 * @returns the label containing its checkbox.
 */
export function Checkbox({ checked, onChange, label, disabled = false, title, className, modalAutofocus = false, indeterminate = false }: {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
  disabled?: boolean
  title?: string | undefined
  className?: string | undefined
  modalAutofocus?: boolean
  indeterminate?: boolean
}) {
  const toggle = useCallback(() => { onChange(!checked) }, [checked, onChange])
  return (
    <Label className={cn('inline-flex', className)} title={title}>
      <CheckboxControl
        className="p-0"
        checked={indeterminate ? 'indeterminate' : checked}
        disabled={disabled}
        data-modal-autofocus={modalAutofocus || undefined}
        onCheckedChange={toggle}
      />
      {label}
    </Label>
  )
}
