/** Package-internal row presentation shared by component, data, and child menu entries. */
import { Tooltip as UiTooltip, TooltipTrigger, TooltipContent } from './components/ui/tooltip.tsx'
import { useId } from 'react'
import type { HTMLAttributes, ReactNode } from 'react'
import clsx from 'clsx'
import type { MenuEntry, MenuRowOptions, MenuLabel, MenuSeparator } from './MenuNavigation.tsx'
import { Check } from 'lucide-react'
import { ShortcutKeys } from './ShortcutKeys.tsx'

import { DropdownMenuSubTrigger, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuShortcut } from './components/ui/dropdown-menu.tsx'
import css from './Menu.styles.ts'

/** Optional props that also accept `undefined`, so data rows can forward absent `MenuItem` fields. */
type OptionalProps<T, K extends keyof T> = { [P in K]?: T[P] | undefined }

/** Package-internal row props: shared data-row fields plus data- and child-row presentation. */
type MenuRowProps = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'onSelect'> & { disabled?: boolean | undefined }
  & Pick<MenuRowOptions, 'children'>
  & OptionalProps<MenuRowOptions, 'icon' | 'shortcut' | 'current' | 'disabledReason' | 'danger' | 'separatorBefore'>
  & {
    /** Whether this data row is the menu's current selection. */
    selected?: boolean
    /** Selection marker: a trailing check, or the row fill. */
    selection?: 'check' | 'fill'
    /** Keep an empty icon column so grouped rows stay aligned. */
    reserveIcon?: boolean
    /** Hide the icon from assistive technology; component rows keep it exposed. */
    decorativeIcon?: boolean
    /** Pointer handlers on the row wrapper, used by submenu parents. */
    wrapperProps?: HTMLAttributes<HTMLDivElement> | undefined
  }

/** Render a focus-stable row with optional selection, shortcut, and disabled explanation.
 * @param props - row content, native button events, and optional pointer wrapper events.
 * @returns one menu item; explained disabled rows remain focusable but never activate.
 */
export function MenuRow({ children, icon, shortcut, current, disabled = false, disabledReason, danger,
  separatorBefore, selected, selection = 'check', reserveIcon, decorativeIcon = true, wrapperProps, ...button }: MenuRowProps) {
  const Item = button['aria-haspopup'] === 'menu' ? DropdownMenuSubTrigger : DropdownMenuItem
  const reasonId = useId()
  const explained = disabled && disabledReason !== undefined
  // Tooltip remains mounted when the explanation changes, preserving button focus.
  return <div {...wrapperProps} className={css.itemWrap}>
    {separatorBefore && <DropdownMenuSeparator className={css.separator} />}
    <UiTooltip delayMs={500} disabled={!explained}>
      <TooltipTrigger asChild>
        <Item {...button} disabled={disabled && !explained} variant={danger ? 'destructive' : 'default'}
          aria-disabled={explained || undefined} aria-describedby={explained ? reasonId : undefined}
          aria-keyshortcuts={shortcut?.aria} aria-current={current === true ? 'page' : undefined}
          className={clsx(selected && selection === 'fill' && 'bg-accent', explained && 'opacity-50')}
          onClick={explained ? undefined : button.onClick}>
          {(icon !== undefined || reserveIcon) && <span aria-hidden={decorativeIcon || undefined} className={css.itemIcon}>{icon}</span>}
          <span className={css.itemLabel}>{children}</span>
          {shortcut !== undefined && <DropdownMenuShortcut aria-hidden="true" className={css.shortcut}><ShortcutKeys keys={shortcut.keys} /></DropdownMenuShortcut>}
          {selected && selection === 'check' && <Check aria-hidden="true" className={css.check} />}
        </Item>
      </TooltipTrigger>
      <TooltipContent side="bottom" portal maxWidth={300}>{disabledReason ?? ''}</TooltipContent>
    </UiTooltip>
    {explained && <span id={reasonId} hidden>{disabledReason}</span>}
  </div>
}

/** Mark icon columns within each separator-delimited data group.
 * @param entries - entries in one menu area.
 * @param contextual - whether to align grouped context-menu icons.
 * @returns entries that reserve a leading icon column.
 */
export function menuIconColumns(entries: readonly MenuEntry[], contextual: boolean): ReadonlySet<MenuEntry> {
  const aligned = new Set<MenuEntry>()
  if (!contextual) return aligned
  let group: MenuEntry[] = []
  const finish = (): void => {
    if (group.some(entry => !('type' in entry) && entry.icon !== undefined)) {
      for (const entry of group) aligned.add(entry)
    }
    group = []
  }
  for (const entry of entries) {
    if ('type' in entry && entry.type === 'separator') finish()
    else group.push(entry)
  }
  finish()
  return aligned
}

/** Render a separator or group heading outside the keyboard walk.
 * @param entry - non-interactive menu entry.
 * @returns the corresponding element.
 */
export function renderMenuDecoration(entry: MenuSeparator | MenuLabel): ReactNode {
  return entry.type === 'separator' ? <DropdownMenuSeparator key={entry.id} className={css.separator} />
    : <DropdownMenuLabel key={entry.id} className={css.label} role="presentation">{entry.text}</DropdownMenuLabel>
}
