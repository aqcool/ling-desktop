"use client"

import * as React from "react"
import { cn } from "../../lib/utils.ts"
import { Tooltip as TooltipPrimitive } from "radix-ui"

import { TooltipSuppression, useTooltipBehavior, type TooltipBehavior } from "../../useTooltipBehavior.ts"
import { ShortcutKeys } from "../../ShortcutKeys.tsx"
import css from "../../Tooltip.styles.ts"

const Behavior = React.createContext<ReturnType<typeof useTooltipBehavior> | null>(null)

function TooltipProvider({
  delayDuration = 0,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Provider>) {
  return (
    <TooltipPrimitive.Provider
      data-slot="tooltip-provider"
      delayDuration={delayDuration}
      {...props}
    />
  )
}

function Tooltip({ delayMs, focusDelayMs, disabled, onlyWhenClipped, openOnClick, ...props }:
  React.ComponentProps<typeof TooltipPrimitive.Root> & TooltipBehavior) {
  const state = useTooltipBehavior({ delayMs, focusDelayMs, disabled: disabled || props.open !== undefined, onlyWhenClipped, openOnClick })
  const behavior = props.open === undefined ? state : { ...state, visible: props.open }
  return (
    <TooltipSuppression.Provider value={behavior.setSuppressed}>
      <Behavior.Provider value={behavior}>
        <TooltipProvider disableHoverableContent>
          <TooltipPrimitive.Root data-slot="tooltip" open={behavior.visible} {...props} />
        </TooltipProvider>
      </Behavior.Provider>
    </TooltipSuppression.Provider>
  )
}

function TooltipTrigger({
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Trigger>) {
  const behavior = React.useContext(Behavior)
  return <TooltipPrimitive.Trigger data-slot="tooltip-trigger" ref={behavior?.anchor} {...behavior?.triggerEvents} {...props} />
}

function TooltipContent({
  portal = true,
  className,
  side = "right",
  gap = 8,
  sideOffset = side === "left" || side === "right" ? 5 : gap - 5,
  maxWidth,
  shortcutKeys,
  children,
  ...props
}: Omit<React.ComponentProps<typeof TooltipPrimitive.Content>, "children"> & {
  children?: React.ReactNode | (() => string)
  gap?: number
  maxWidth?: number | undefined
  shortcutKeys?: readonly string[] | undefined
  portal?: boolean
}) {
  const behavior = React.useContext(Behavior)
  if (!behavior?.visible) return null
  const { id, bubble, pinned, dismiss } = behavior
  const label = typeof children === "function" ? children() : children
  const content = (
    <TooltipPrimitive.Content
      data-slot="tooltip-content"
      id={id}
      ref={bubble}
      side={side}
      onEscapeKeyDown={dismiss}
      data-portal={portal || undefined}
      data-pinned={pinned || undefined}
      data-has-shortcut={shortcutKeys?.length ? true : undefined}
      aria-labelledby={shortcutKeys?.length ? id + "-label" : undefined}
      style={maxWidth === undefined ? undefined : { maxWidth: `min(${maxWidth}px, calc(100vw - 24px))` }}
      sideOffset={sideOffset}
      className={cn(
        "z-50 w-fit origin-(--radix-tooltip-content-transform-origin) animate-in rounded-md bg-foreground px-3 py-1.5 text-xs text-balance text-background fade-in-0 zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95",
        css.bubble, className
      )}
      {...props}
    >
      <span className={css.body} id={id + "-label"} aria-label={shortcutKeys?.length ? [label, ...shortcutKeys].filter(Boolean).join(" ") : undefined}>
        {label && <span className={css.label}>{label}</span>}
        {shortcutKeys && shortcutKeys.length > 0 && <ShortcutKeys keys={shortcutKeys} variant="tooltip" />}
      </span>
      <TooltipPrimitive.Arrow className="z-50 size-2.5 translate-y-[calc(-50%_-_2px)] rotate-45 rounded-[2px] bg-foreground fill-foreground" />
    </TooltipPrimitive.Content>
  )
  return portal ? <TooltipPrimitive.Portal container={document.body}>{content}</TooltipPrimitive.Portal> : content
}

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider }
