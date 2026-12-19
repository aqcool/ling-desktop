/**
 * Controlled risk acknowledgement dialog shared by product surfaces that
 * must gate a sensitive action behind an explicit checkbox.
 */
import { useCallback } from 'react'
import { Button as UiButton } from './components/ui/button.tsx'
import { Label as UiLabel } from './components/ui/label.tsx'
import { Checkbox as UiCheckbox } from './components/ui/checkbox.tsx'
import { Dialog, DialogTitle, DialogHeader, DialogFooter, DialogContent } from './components/ui/dialog.tsx'
import { TriangleAlert as DialogWarningIcon } from 'lucide-react'




export interface RiskConfirmationProps {
  open: boolean
  title: string
  description: string
  acknowledgeLabel: string
  cancelLabel: string
  closeLabel: string
  confirmLabel: string
  acknowledged: boolean
  disabled?: boolean
  onAcknowledgedChange: (acknowledged: boolean) => void
  onCancel: () => void
  onConfirm: () => void
}

/**
 * Render one in-page confirmation whose primary action is unavailable until
 * the caller-controlled acknowledgement is checked.
 */
export function RiskConfirmation({
  open,
  title,
  description,
  acknowledgeLabel,
  cancelLabel,
  closeLabel,
  confirmLabel,
  acknowledged,
  disabled = false,
  onAcknowledgedChange,
  onCancel,
  onConfirm,
}: RiskConfirmationProps) {
  const handleCheckboxCheckedChange = useCallback<NonNullable<React.ComponentProps<typeof UiCheckbox>['onCheckedChange']>>((value) => { onAcknowledgedChange(value === true) }, [onAcknowledgedChange])
  return (
    <Dialog open={open} onOpenChange={onCancel}>
      <DialogContent aria-label={title} aria-describedby={undefined} closeLabel={closeLabel} className="flex max-h-[calc(100dvh-48px)] flex-col overflow-hidden max-w-[420px]">
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
          <DialogHeader className="pr-6">
            <DialogTitle className="flex items-center gap-2"><DialogWarningIcon />{title}</DialogTitle>
          </DialogHeader>
          <div>
            <p className="m-0 text-sm leading-5 text-muted-foreground">{description}</p>
            <UiLabel className="mt-4">
              <UiCheckbox disabled={disabled} data-modal-autofocus checked={acknowledged} onCheckedChange={handleCheckboxCheckedChange} />
              {acknowledgeLabel}
            </UiLabel>
          </div>
        </div>
        <DialogFooter>
          <UiButton type="button" variant="outline" onClick={onCancel}>
            {cancelLabel}
          </UiButton>
          <UiButton type="button"
            disabled={disabled || !acknowledged}
            onClick={onConfirm}>
            {confirmLabel}
          </UiButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
