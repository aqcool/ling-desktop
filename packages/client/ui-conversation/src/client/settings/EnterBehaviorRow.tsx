/** General Settings row for the Composer's busy-state Enter preference. */
import { useCallback, useState } from 'react'
import type { SnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { MenuNavigation, DropdownMenu, UiButton, IconChevronDownOutlineRegular, DropdownMenuContent, DropdownMenuTrigger } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { BusyEnterBehavior } from '../contract/composer-submission.ts'
import type { ConversationKey } from '../locales.ts'

/** Registration-side preference face. */
export interface EnterBehaviorRowInjected {
  hooks: {
    /** Persisted busy-state preference bound as useBusyEnter. */
    busyEnter: SnapshotStore<BusyEnterBehavior>
  }
  /** Change the busy-state plain-Enter behavior. */
  setBusyEnter: (behavior: BusyEnterBehavior) => void
}

/** Full Settings-row props. */
export type EnterBehaviorRowProps =
  PropsRuntime<'settings.general.group.interaction.item'>
  & PropsLocale<'conversation'>
  & InjectFace<EnterBehaviorRowInjected>

const OPTIONS: readonly {
  id: BusyEnterBehavior
  label: ConversationKey
}[] = [
  { id: 'queue', label: 'settings.enter.queue' },
  { id: 'steer', label: 'settings.enter.steer' },
]

/**
 * Render the busy-state Enter behavior selector.
 * @param props - composed Settings slot props.
 * @returns the preference row.
 */
export function EnterBehaviorRow({ useBusyEnter, setBusyEnter, t }: EnterBehaviorRowProps) {
  const behavior = useBusyEnter(value => value)
  const [open, setOpen] = useState(false)
  const closeMenu = useCallback((): void => { setOpen(false) }, [])
  const toggleMenu = useCallback((): void => { setOpen(value => !value) }, [])
  const selectBehavior = useCallback((id: string): void => {
    setOpen(false)
    setBusyEnter(id as BusyEnterBehavior)
  }, [setBusyEnter])
  const selectedLabel = behavior === 'queue' ? 'settings.enter.queue' : 'settings.enter.steer'

  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium leading-5 text-foreground">{t('settings.enter.title')}</div>
        <div className="mt-1 text-[13px] leading-5 text-muted-foreground">{t('settings.enter.description')}</div>
      </div>
      <DropdownMenu open={open} modal={false}>
        <MenuNavigation
          open={open}
          onClose={closeMenu}
          items={OPTIONS.map(option => ({ id: option.id, label: t(option.label) }))}
          selectedId={behavior}
          onSelect={selectBehavior}
          align="end"
          portal
          anchor={(
            <UiButton variant="outline" size="sm"
              type="button"
              className="inline-flex shrink-0 items-center gap-1.5"
              aria-haspopup="menu"
              aria-expanded={open}
              onClick={toggleMenu}
            >
              {t(selectedLabel)}
              <IconChevronDownOutlineRegular className="size-3.5 shrink-0 text-muted-foreground" />
            </UiButton>
          )} >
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
