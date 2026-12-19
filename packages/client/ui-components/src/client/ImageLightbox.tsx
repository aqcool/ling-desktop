import { Button } from './components/ui/button.tsx'
import { X } from 'lucide-react'
import type { HTMLAttributes } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Dialog, DialogContent, DialogTitle } from './components/ui/dialog.tsx'
import { modalSelector } from './useModalLayer.ts'

function keepOpen(event: Event) { event.preventDefault() }

/** Lightbox strings the owner resolves from its own locale namespace. */
export interface ImageLightboxLabels {
  /** Accessible name of the preview dialog. */
  dialog: string
  /** Accessible label of the close control. */
  close: string
}

/**
 * Document-level original-image preview opened by clicking a thumbnail.
 * Closes on Escape, backdrop press, or the close control, and restores focus
 * to the opener on unmount. Rendered through a body portal: an opener inside
 * a transformed or filtered ancestor would otherwise trap the fixed backdrop
 * in that ancestor's box instead of covering the viewport.
 *
 * @param props.src - the original image URL.
 * @param props.alt - the image's alt text.
 * @param props.labels - dialog and close-control strings.
 * @param props.contextMenuProps - optional original-image gesture bindings.
 * @param props.onClose - dismiss callback owned by the opener.
 * @returns the modal preview dialog.
 */
export function ImageLightbox({ src, alt, labels, onClose, contextMenuProps }: {
  src: string
  alt: string
  labels: ImageLightboxLabels
  onClose: () => void
  contextMenuProps?: Pick<HTMLAttributes<HTMLElement>, 'onContextMenu' | 'onKeyDown' | 'tabIndex'> | undefined
}) {
  const panel = useRef<HTMLDivElement>(null)
  const [previous] = useState(() => document.activeElement)
  useEffect(() => {
    return () => { if (previous instanceof HTMLElement && previous.isConnected) previous.focus() }
  }, [previous])
  const escape = useCallback((event: KeyboardEvent) => {
    if (event.isComposing || event.repeat || [...document.querySelectorAll(modalSelector)].at(-1) !== panel.current) {
      event.preventDefault()
      return
    }
    event.stopPropagation()
  }, [])
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent ref={panel} aria-modal="true" aria-describedby={undefined} showCloseButton={false}
        onEscapeKeyDown={escape} onPointerDownOutside={keepOpen}
        overlayProps={{ className: 'z-[1000]', onMouseDown: onClose }}
        className="z-[1000] w-fit max-w-[calc(100vw-5rem)] overflow-hidden p-0 sm:max-w-[calc(100vw-5rem)]">
        <DialogTitle className="sr-only">{labels.dialog}</DialogTitle>
        <img className="max-h-[calc(100dvh-5rem)] max-w-[min(100%,1600px)] object-contain" src={src} alt={alt} {...contextMenuProps} />
        <Button type="button" variant="secondary" size="icon" className="absolute top-3 right-3"
          data-modal-autofocus aria-label={labels.close} onClick={onClose}>
          <X />
        </Button>
      </DialogContent>
    </Dialog>
  )
}
