import { useEffect, useState, type DragEvent, type ReactNode } from 'react'
import { cn } from './lib/utils.ts'

/** Viewport rectangle, in px. */
export interface DropZoneRect {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

/** Props of {@link DropZone}. */
export interface DropZoneProps {
  readonly rect: DropZoneRect
  readonly icon: ReactNode
  readonly label: string
  readonly quiet?: boolean | undefined
  readonly raised?: boolean | undefined
  readonly onDrop: () => void
}

/**
 * Drop target over one viewport rectangle for a drag that starts inside the application.
 */
export function DropZone({ rect, icon, label, quiet = false, raised = false, onDrop }: DropZoneProps) {
  const [zone, setZone] = useState<HTMLDivElement | null>(null)
  const [over, setOver] = useState(false)
  const [elsewhere, setElsewhere] = useState(false)
  useEffect(() => {
    if (zone === null) return
    const track = (event: globalThis.DragEvent): void => {
      const under = (event.target as Partial<Element>).closest?.('[data-drop-zone]')
      setElsewhere(under != null && under !== zone)
    }
    const doc = zone.ownerDocument
    doc.addEventListener('dragenter', track, true)
    doc.addEventListener('dragover', track, true)
    return () => {
      doc.removeEventListener('dragenter', track, true)
      doc.removeEventListener('dragover', track, true)
    }
  }, [zone])
  const accept = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault()
    event.stopPropagation()
    event.dataTransfer.dropEffect = 'copy'
    setOver(true)
  }
  const hiddenCard = (quiet || elsewhere) && !over
  return (
    <div
      ref={setZone}
      className={cn('fixed p-2', raised ? 'z-[920]' : 'z-[900]')}
      style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }}
      data-drop-zone=""
      data-active={over || undefined}
      data-quiet={quiet || elsewhere || undefined}
      data-raised={raised || undefined}
      onDragEnter={accept}
      onDragOver={accept}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false)
      }}
      onDrop={(event) => {
        event.preventDefault()
        event.stopPropagation()
        setOver(false)
        onDrop()
      }}
    >
      <div
        className={cn(
          'flex size-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed bg-black/50 transition-all',
          over
            ? 'border-primary text-primary'
            : 'border-border text-muted-foreground',
          hiddenCard && 'opacity-0',
        )}
      >
        {icon}
        <span className="text-sm font-medium">{label}</span>
      </div>
    </div>
  )
}
