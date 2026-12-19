import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Toast as ToastRoot, ToastAction, ToastDescription, ToastProvider, ToastViewport } from './components/ui/toast.tsx'
import { CircleCheck } from 'lucide-react'

/** Full-opacity hold before the fade starts, when the owner names none. */
const HOLD_MS = 3000
/** Fade duration. */
const FADE_MS = 1000

/**
 * Transient top-center banner: slides in, holds at full opacity, fades out,
 * then reports done so the owner can unmount it.
 */
export function Toast({ text, icon, tone, anchor, holdMs = HOLD_MS, actions, onDone }: {
  text: string
  icon?: ReactNode
  tone?: 'success'
  anchor?: HTMLElement | null
  holdMs?: number
  actions?: readonly { label: string; prefix?: string; onClick: () => void }[]
  onDone: () => void
}) {
  const latestOnDone = useRef(onDone)
  useLayoutEffect(() => { latestOnDone.current = onDone }, [onDone])
  const [fading, setFading] = useState(false)
  useEffect(() => {
    const fadeTimer = setTimeout(() => { setFading(true) }, holdMs)
    const doneTimer = setTimeout(() => { latestOnDone.current() }, holdMs + FADE_MS)
    return () => {
      clearTimeout(fadeTimer)
      clearTimeout(doneTimer)
    }
  }, [holdMs])
  const [left, setLeft] = useState<number | null>(null)
  useLayoutEffect(() => {
    if (anchor == null) return
    const measure = (): void => {
      const rect = anchor.getBoundingClientRect()
      setLeft(rect.left + rect.width / 2)
    }
    measure()
    window.addEventListener('resize', measure)
    return () => { window.removeEventListener('resize', measure) }
  }, [anchor])
  return createPortal(
    <ToastProvider duration={Infinity}>
      <ToastRoot
        open
        role="alert"
        aria-live="off"
        data-slot="toast"
        data-fading={fading ? '' : undefined}
        className="pointer-events-none starting:-translate-y-2 starting:opacity-0 motion-reduce:transition-none data-[fading]:duration-1000 data-[fading]:opacity-0"
      >
        {(tone === 'success' || icon !== undefined) && (
          <span className="shrink-0" data-tone={tone} aria-hidden>
            {tone === 'success' ? <CircleCheck size={16} /> : icon}
          </span>
        )}
        <ToastDescription className="min-w-0 flex-1 break-words">
          {text}
          {actions?.map(action => (
            <Fragment key={action.label}>
              {action.prefix}
              <ToastAction className="pointer-events-auto" altText={action.label} onClick={action.onClick}>{action.label}</ToastAction>
            </Fragment>
          ))}
        </ToastDescription>
      </ToastRoot>
      <ToastViewport
        hotkey={[]}
        label={text}
        className="pointer-events-none z-[1200] m-0 box-border list-none -translate-x-1/2 sm:top-0 sm:right-auto sm:bottom-auto"
        style={{ left: left ?? '50%' }}
      />
    </ToastProvider>,
    document.body,
  )
}
