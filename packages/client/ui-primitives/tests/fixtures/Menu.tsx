/** Adapts data-driven menus for the existing interaction fixtures. */
import type { ReactNode } from 'react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '../../src/client/components/ui/dropdown-menu.tsx'
import { MenuNavigation, type MenuRowOptions } from '../../src/client/MenuNavigation.tsx'
import { MenuRow } from '../../src/client/MenuRow.tsx'
export type { MenuEntry } from '../../src/client/MenuNavigation.tsx'

/**
 * Render one `role="menuitem"` row for a {@link Menu} whose rows are
 * components rather than `items` data: the same markup and styling as a data
 * row, so it joins the list's keyboard walk and post-selection focus return
 * without any shared state. Closing the menu stays the owner's decision, as
 * it is for data rows.
 * @param props.entries - visible row label.
 * @param props.shortcut - effective key labels and accessible combination.
 * @param props.icon - optional leading icon.
 * @param props.current - whether the row identifies the currently displayed page or view.
 * @param props.disabled - whether the row cannot be activated.
 * @param props.disabledReason - why a disabled row cannot be activated, shown in a tooltip and read as its description.
 * @param props.danger - whether to use the destructive row colors.
 * @param props.separatorBefore - whether this row starts a new group (hairline above it).
 * @param props.onSelect - row activation callback.
 * @returns one menu-item row.
 */
export function MenuItemButton({ onSelect, ...props }: MenuRowOptions) {
  return <MenuRow {...props} decorativeIcon={false} onClick={onSelect} />
}

/** Fixture for existing menu interaction tests. */
export function Menu({ children, ...props }: Omit<React.ComponentProps<typeof MenuNavigation>, 'children' | 'entries'> & { children?: ReactNode }) {
  return <DropdownMenu open={props.open} modal={false}>
    <MenuNavigation {...props} entries={children}>{({ anchor, anchorProps, triggerProps, content }) => (
      <span {...anchorProps}>
        {anchor}
        {triggerProps !== undefined && <DropdownMenuTrigger asChild><span {...triggerProps} /></DropdownMenuTrigger>}
        {content !== undefined && <DropdownMenuContent {...content} />}
      </span>
    )}</MenuNavigation>
  </DropdownMenu>
}
