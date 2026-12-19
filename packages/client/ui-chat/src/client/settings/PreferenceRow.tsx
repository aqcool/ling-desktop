/** Localized two-column selector shared by Chat preference rows. */
import { useCallback, useRef, useState } from 'react'
import { MenuNavigation, DropdownMenu, UiButton, IconChevronDownOutlineRegular, DropdownMenuContent, DropdownMenuTrigger } from '@deepseek-ai/dsh-client-ui-primitives/client'

/**
 * Render a preference label and its menu; selection restores focus before publishing the new value.
 * @param props - localized copy, selected value, choices, and mutation callback.
 * @returns the settings row.
 */
export function PreferenceRow({ title, description, value, selectedLabel, options, onSelect }: {
  title: string
  description: string
  value: string
  selectedLabel: string
  options: readonly { id: string; label: string }[]
  onSelect: (value: string) => void
}) {
  const [open, setOpen] = useState(false)
  const selectorRef = useRef<HTMLButtonElement>(null)
  const closeMenu = useCallback(() => { setOpen(false) }, [])
  const selectMode = useCallback((id: string) => {
    selectorRef.current?.focus({ preventScroll: true })
    closeMenu()
    onSelect(id)
  }, [closeMenu, onSelect])
  const handleButtonClick = useCallback(() => { setOpen(value => !value) }, [setOpen])
  const selector = (
    <UiButton variant="outline" size="sm"
      ref={selectorRef}
      type="button"
      className="inline-flex shrink-0 items-center gap-1.5 font-normal"
      aria-haspopup="menu"
      aria-expanded={open}
      onClick={handleButtonClick}
    >
      {selectedLabel}
      <IconChevronDownOutlineRegular className="size-3.5 shrink-0 text-muted-foreground" />
    </UiButton>
  )

  return (
    <div className="flex items-center justify-between gap-4 py-3 [&:not(:first-child)]:border-t [&:not(:first-child)]:border-border">
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium leading-5 text-foreground">{title}</div>
        <div className="mt-1 text-[13px] leading-5 text-muted-foreground">{description}</div>
      </div>
      <DropdownMenu open={open} modal={false}>
        <MenuNavigation
          open={open}
          onClose={closeMenu}
          items={options}
          selectedId={value}
          onSelect={selectMode}
          align="end"
          portal
          anchor={selector} >
          {({ anchor, anchorProps, triggerProps, content }) => (
            <span {...anchorProps}>
              {anchor}
              {triggerProps !== undefined && <DropdownMenuTrigger asChild><span {...triggerProps} /></DropdownMenuTrigger>}
              {content !== undefined && <DropdownMenuContent {...content} />}
            </span>
          )}
        </MenuNavigation>
      </DropdownMenu>
    </div>
  )
}
