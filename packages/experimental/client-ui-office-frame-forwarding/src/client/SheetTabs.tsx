/** Scrollable Office part navigation; the native document remains the selection owner. */
import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Tabs, TabsList, TabsTrigger, MenuNavigation, DropdownMenu, TooltipContent, UiButton, TooltipTrigger, UiTooltip, IconFlatListOutlineRegular, DropdownMenuContent, DropdownMenuTrigger } from '@deepseek-ai/dsh-client-ui-components/client'
import css from './SheetTabs.styles.ts'

interface Part {
  index: number
  name: string
}

function reveal(button: HTMLElement, scroller: HTMLElement): void {
  const bounds = button.getBoundingClientRect()
  const viewport = scroller.getBoundingClientRect()
  if (bounds.left < viewport.left) scroller.scrollLeft += bounds.left - viewport.left
  else if (bounds.right > viewport.right) scroller.scrollLeft += bounds.right - viewport.right
}

/**
 * Render name-only sheet or slide tabs and an overflow menu.
 * @param props.parts - native part indices and names in display order.
 * @param props.selected - native active part index.
 * @param props.onSelect - request a native part change.
 * @param props.label - localized tab-list name.
 * @param props.listLabel - localized overflow-menu action.
 * @param props.panelId - shared sheet panel controlled by these tabs.
 * @returns part navigation with one tab stop and Left/Right/Home/End activation.
 */
export function SheetTabs({ parts, selected, onSelect, label, listLabel, panelId }: {
  parts: readonly Part[]
  selected: number
  onSelect: (part: number) => void
  label: string
  listLabel: string
  panelId: string
}): ReactNode {
  const root = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const tabs = useRef<HTMLDivElement>(null)
  const [overflow, setOverflow] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const closeMenu = useCallback((): void => { setMenuOpen(false) }, [])
  const selectFromMenu = useCallback((id: string): void => { setMenuOpen(false); onSelect(Number(id)) }, [onSelect])
  const toggleMenu = useCallback((): void => { setMenuOpen(value => !value) }, [])

  useLayoutEffect(() => {
    const container = root.current as HTMLDivElement, list = tabs.current as HTMLDivElement, scroll = scroller.current as HTMLDivElement
    const update = () => {
      // Compare against the whole strip so removing the menu cannot reintroduce overflow.
      const overflowing = list.scrollWidth > container.clientWidth
      setOverflow(overflowing)
      const active = list.querySelector<HTMLButtonElement>('[aria-selected="true"]')
      if (!overflowing) {
        if (menuOpen || container.querySelector('[aria-haspopup="menu"]') === document.activeElement) active?.focus({ preventScroll: true })
        setMenuOpen(false)
      }
      if (active !== null) reveal(active, scroll)
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(container)
    observer.observe(list)
    observer.observe(scroll)
    return () => { observer.disconnect() }
  }, [parts, menuOpen, selected])

  const tabsHandlers = {
    onValueChange: (value) => { onSelect(Number(value)) },
  } satisfies React.ComponentProps<typeof Tabs>
  return (
    <div className={css.navigation} ref={root}>
      <Tabs value={String(selected)} {...tabsHandlers} className={css.scroller} ref={scroller}>
        <TabsList aria-label={label} ref={tabs} className="w-max min-w-full justify-start">
          {parts.map(part => (
            <UiTooltip key={part.index} delayMs={400}>
              <TooltipTrigger asChild>
                <TabsTrigger value={String(part.index)} id={`${panelId}-sheet-${part.index}`} aria-controls={panelId}
                  className="max-w-[180px] flex-none">
                  <span className={css.name}>{part.name}</span>
                </TabsTrigger>
              </TooltipTrigger>
              <TooltipContent side="top" portal>{part.name}</TooltipContent>
            </UiTooltip>
          ))}
        </TabsList>
      </Tabs>
      {overflow && (
        <DropdownMenu open={menuOpen} modal={false}>
          <MenuNavigation
            open={menuOpen}
            onClose={closeMenu}
            onSelect={selectFromMenu}
            selectedId={String(selected)}
            items={parts.map(part => ({ id: String(part.index), label: part.name }))}
            portal
            side="top"
            align="end"
            autoFocus
            className={css.menu}
            anchor={
              <UiTooltip disabled={menuOpen}>
                <TooltipTrigger asChild>
                  <span className={css.tabAnchor}>
                    <UiButton type="button" variant="ghost" size="icon-sm"
                      className={css.listButton}
                      aria-label={listLabel}
                      aria-haspopup="menu"
                      aria-expanded={menuOpen}
                      onClick={toggleMenu}><IconFlatListOutlineRegular size={16} /></UiButton>
                  </span>
                </TooltipTrigger>
                <TooltipContent side="top" portal>{listLabel}</TooltipContent>
              </UiTooltip>
            } >
            {({ anchor, anchorProps, triggerProps, content }) => (
              <span {...anchorProps}>
                {anchor}
                {triggerProps !== undefined && <DropdownMenuTrigger asChild><span {...triggerProps} /></DropdownMenuTrigger>}
                {content !== undefined && <DropdownMenuContent {...content} />}
              </span>
            )}
          </MenuNavigation>
        </DropdownMenu>
      )}
    </div>
  )
}
