"use client"

import * as React from "react"
import { cn } from "../../lib/utils.ts"
import { XIcon } from "lucide-react"
import { Dialog as DialogPrimitive } from "radix-ui"

import { Button } from "./button.tsx"
import { useModalLayer } from "../../useModalLayer.ts"

const DialogState = React.createContext<{ open: boolean; modal: boolean; dismiss: () => void } | null>(null)

function focusInitial(event: Event): void {
  const initial = event.target instanceof HTMLElement && event.target.querySelector<HTMLElement>("[data-modal-autofocus]")
  if (initial) {
    event.preventDefault()
    initial.focus({ preventScroll: true })
  }
}

function keepOpen(event: Event): void { event.preventDefault() }

function Dialog({
  open: controlledOpen,
  defaultOpen = false,
  modal = true,
  onOpenChange,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) {
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen)
  const open = controlledOpen ?? uncontrolledOpen
  const changeOpen = React.useCallback((next: boolean) => {
    if (controlledOpen === undefined) setUncontrolledOpen(next)
    onOpenChange?.(next)
  }, [controlledOpen, onOpenChange])
  const dismiss = React.useCallback(() => { changeOpen(false) }, [changeOpen])
  const state = React.useMemo(() => ({ open, modal, dismiss }), [open, modal, dismiss])
  return <DialogState.Provider value={state}>
    <DialogPrimitive.Root data-slot="dialog" open={open} modal={modal} onOpenChange={changeOpen} {...props} />
  </DialogState.Provider>
}

function DialogTrigger({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      className={cn(
        "fixed inset-0 z-50 bg-black/50 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0",
        className
      )}
      {...props}
    />
  )
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  closeLabel = "Close",
  container = document.body,
  overlayProps,
  backdropBlur,
  ref,
  onEscapeKeyDown,
  onOpenAutoFocus = focusInitial,
  onPointerDownOutside = keepOpen,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  closeLabel?: string | undefined
  container?: HTMLElement
  overlayProps?: React.ComponentProps<typeof DialogOverlay>
  backdropBlur?: boolean | undefined
  showCloseButton?: boolean
}) {
  const state = React.useContext(DialogState)
  const [element, setElement] = React.useState<HTMLDivElement | null>(null)
  const dialog = React.useMemo(() => ({ current: element }), [element])
  const previousFocus = React.useRef<Element | null>(null)
  const dismiss = React.useCallback(() => { state?.dismiss() }, [state])
  const guardEscape = useModalLayer(dialog, state?.open === true && state.modal, dismiss, previousFocus)
  const contentRef = React.useCallback((node: HTMLDivElement | null) => {
    setElement(node)
    if (typeof ref === "function") {
      const cleanup = ref(node)
      if (typeof cleanup === "function") return () => {
        cleanup()
        setElement(null)
      }
      return
    }
    if (ref) ref.current = node
  }, [ref])
  const handleOpenFocus = React.useCallback((event: Event) => {
    if (event.target instanceof HTMLElement) {
      previousFocus.current = event.target.ownerDocument.activeElement
    }
    onOpenAutoFocus(event)
  }, [onOpenAutoFocus])
  const handleEscape = React.useCallback((event: KeyboardEvent) => {
    guardEscape(event)
    if (!event.defaultPrevented) onEscapeKeyDown?.(event)
  }, [guardEscape, onEscapeKeyDown])
  return (
    <DialogPortal container={container} data-slot="dialog-portal">
      <DialogOverlay onClick={dismiss} {...overlayProps}
        className={cn("z-[1000]", backdropBlur && "backdrop-blur-xs", overlayProps?.className)} />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        ref={contentRef}
        aria-modal={state?.modal || undefined}
        onEscapeKeyDown={handleEscape}
        onOpenAutoFocus={handleOpenFocus}
        onPointerDownOutside={onPointerDownOutside}
        className={cn(
          "fixed top-[50%] left-[50%] z-[1000] grid w-full max-w-[calc(100%-2rem)] translate-x-[-50%] translate-y-[-50%] gap-4 rounded-lg border bg-background p-6 shadow-lg duration-200 outline-none data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 sm:max-w-lg",
          className
        )}
        {...props}
      >
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            className="absolute top-4 right-4 rounded-xs p-0 opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:outline-hidden disabled:pointer-events-none data-[state=open]:bg-accent data-[state=open]:text-muted-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"
          >
            <XIcon className="block" />
            <span className="sr-only">{closeLabel}</span>
          </DialogPrimitive.Close>
        )}
        {children}
      </DialogPrimitive.Content>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-2 text-center sm:text-left", className)}
      {...props}
    />
  )
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end",
        className
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close asChild>
          <Button variant="outline">Close</Button>
        </DialogPrimitive.Close>
      )}
    </div>
  )
}

function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn("text-lg leading-none font-semibold", className)}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
