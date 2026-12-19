/** Formatted hover notice that keeps the pending approval unanswered. */
import { useCallback, useEffect, useId, useRef, useState, type FocusEvent, type PointerEvent } from 'react'
import {
  UiButton, IconWarningOutlineRegular, Popover, PopoverAnchor, PopoverContent, preservePanelFocus, Tag, isBehindModal,
  observeComposition, useDismissOnOutsidePointer, usePointerGrace,
} from '@deepseek-ai/dsh-client-ui-components/client'
import type { GlobalStandardProps } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ApprovalCardInput } from './contract/slots.ts'

/**
 * Present caller-owned risks on hover, keyboard focus, or touch activation.
 * @param props Localized warning content and the portal that places the hover card in the application document.
 * @returns The warning tag and its readable, nonmodal hover card.
 */
export function ApprovalWarning({ warning, Portal }: {
  warning: NonNullable<ApprovalCardInput['warning']>
  Portal: ReturnType<GlobalStandardProps['useDocumentPortal']>
}) {
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const id = useId()
  const titleId = useId()
  useDismissOnOutsidePointer(anchor, open, setOpen, panel)
  const { arm: armClose, cancel: cancelClose } = usePointerGrace(() => {
    if (anchor.current?.matches(':focus-visible')
      || (panel.current?.contains(document.activeElement) && document.activeElement?.matches(':focus-visible'))) return
    setOpen(false)
  })
  const show = useCallback(() => {
    if (isBehindModal(anchor.current)) return
    cancelClose()
    setOpen(true)
  }, [cancelClose])
  const enter = useCallback((event: PointerEvent<HTMLElement>) => {
    if (event.pointerType === 'touch' || !window.matchMedia('(any-hover: hover)').matches) return
    show()
  }, [show])
  const leave = useCallback((event: PointerEvent<HTMLElement>) => {
    if (event.pointerType !== 'touch') armClose()
  }, [armClose])
  const blur = useCallback((event: FocusEvent<HTMLElement>) => {
    const next = event.relatedTarget
    if (anchor.current?.contains(next) || panel.current?.contains(next)) return
    cancelClose()
    setOpen(false)
  }, [cancelClose])
  const showOnFocusVisible = useCallback((event: FocusEvent<HTMLButtonElement>) => {
    if (event.currentTarget.matches(':focus-visible')) show()
  }, [show])
  useEffect(() => {
    if (!open) return
    const composition = observeComposition(document)
    const close = () => { cancelClose(); setOpen(false) }
    const focusOutside = (event: Event) => {
      const target = event.target as Node
      if (!anchor.current?.contains(target) && !panel.current?.contains(target)) close()
    }
    const visibilityChanged = () => { if (document.visibilityState === 'hidden') close() }
    const dismiss = (event: KeyboardEvent) => {
      if (composition.guards(event) || isBehindModal(anchor.current) || event.defaultPrevented
        || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      if (event.repeat) return
      cancelClose()
      if (panel.current?.contains(document.activeElement)) anchor.current?.focus()
      setOpen(false)
    }
    document.addEventListener('keydown', dismiss, true)
    document.addEventListener('focusin', focusOutside)
    document.addEventListener('visibilitychange', visibilityChanged)
    window.addEventListener('blur', close)
    return () => {
      document.removeEventListener('keydown', dismiss, true)
      document.removeEventListener('focusin', focusOutside)
      document.removeEventListener('visibilitychange', visibilityChanged)
      window.removeEventListener('blur', close)
      composition.dispose()
    }
  }, [open, cancelClose])
  return <>
    <UiButton type="button" variant="ghost" size="sm" ref={anchor}
      className="p-0 shrink-0"
      aria-haspopup="dialog"
      aria-expanded={open} aria-controls={open ? id : undefined} onClick={show}
      onPointerEnter={enter} onPointerLeave={leave}
      onFocus={showOnFocusVisible} onBlur={blur}>
      <Tag tone="warning" className="gap-1">
        <IconWarningOutlineRegular size={12} />{warning.label}
      </Tag>
    </UiButton>
    {open && <Portal>
      <Popover open>
        <PopoverAnchor virtualRef={anchor} />
        <PopoverContent side="top" align="end" sideOffset={6} collisionPadding={12}
          onOpenAutoFocus={preservePanelFocus} onCloseAutoFocus={preservePanelFocus} ref={panel} id={id} role="dialog" aria-labelledby={titleId} tabIndex={-1}
          className="z-[1100] w-[min(420px,calc(100vw-24px))] max-h-(--radix-popover-content-available-height) overflow-y-auto leading-5 [&_p]:mt-4 [&_p]:mb-0 [&_p]:mx-0 [&_p+p:last-child]:border-0 [&_p+p:last-child]:border-t [&_p+p:last-child]:border-solid [&_p+p:last-child]:border-t-border [&_p+p:last-child]:pt-4 [&_p+p:last-child]:text-foreground [&_p+p:last-child]:font-medium"
          onPointerEnter={enter} onPointerLeave={leave} onFocus={cancelClose} onBlur={blur}>
          <h3 id={titleId} className="m-0 text-foreground text-base leading-6 font-medium">{warning.title}</h3>
          {warning.detail.split('\n\n').map(paragraph => <p key={paragraph}>{paragraph}</p>)}
        </PopoverContent>
      </Popover>
    </Portal>}
  </>
}
