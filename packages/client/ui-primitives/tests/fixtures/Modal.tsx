import type { KeyboardEventHandler, ReactNode } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../src/client/components/ui/dialog.tsx'
import { TriangleAlert } from 'lucide-react'
import { cn } from '../../src/client/lib/utils.ts'

interface ModalBaseProps {
  open: boolean
  onClose: () => void
  title: string
  tone?: 'warning'
  description?: string
  children?: ReactNode
  footer?: ReactNode
  className?: string
  contentClassName?: string
  shortcutModal?: string
  onKeyDownCapture?: KeyboardEventHandler<HTMLDivElement>
  backdropBlur?: boolean | undefined
}

type ModalProps = ModalBaseProps & (
  | { headless: true; closeLabel?: never }
  | { headless?: false; closeLabel: string }
)

/**
 * Render a centered, body-portaled modal using the shared desktop modal stack.
 */
export function Modal({
  open, onClose, title, closeLabel, description, children, footer, className, contentClassName,
  onKeyDownCapture, headless = false, backdropBlur = false, shortcutModal, tone,
}: ModalProps) {
  if (!open) return null
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent backdropBlur={backdropBlur}
        aria-label={title}
        {...(!description || headless ? { 'aria-describedby': undefined } : {})}
        data-shortcut-modal={shortcutModal}
        onKeyDownCapture={onKeyDownCapture}
        showCloseButton={!headless}
        closeLabel={closeLabel}
        className={cn('flex max-h-[calc(100dvh-48px)] flex-col overflow-hidden', headless && 'gap-0 p-0', className)}
      >
        {headless
          ? <><DialogTitle asChild><span className="sr-only">{title}</span></DialogTitle>{children}</>
          : (
            <>
              <div className={cn('flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto', contentClassName)}>
                <DialogHeader className="pr-6">
                  <DialogTitle className="m-0 flex items-center gap-2">
                    {tone === 'warning' && <TriangleAlert size={18} aria-hidden="true" />}
                    {title}
                  </DialogTitle>
                  {description && <DialogDescription className="m-0">{description}</DialogDescription>}
                </DialogHeader>
                {children !== undefined && <div>{children}</div>}
              </div>
              {footer !== undefined && <DialogFooter>{footer}</DialogFooter>}
            </>
          )}
      </DialogContent>
    </Dialog>
  )
}
