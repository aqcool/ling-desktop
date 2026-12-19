/**
 * Permission preference row: the default preset for subsequently created
 * sessions. Current-session switches remain on the composer `/permission`
 * control.
 */

import { useCallback, useEffect, useState } from 'react'
import type { SnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { MenuNavigation, DropdownMenu, UiButton, IconChevronDownOutlineRegular, RiskConfirmation, DropdownMenuContent, DropdownMenuTrigger } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PermissionSettingsState } from './settings-store.ts'
import type { PermissionSettingsKey } from './locales.ts'
import { displayPermissionPreset, FULL_ACCESS_PRESET } from './presentation.ts'

/** Registration-side business face for the host-backed preference. */
export interface PermissionRowInjected {
  hooks: {
    /** Permission settings snapshot bound by the renderer as usePermission. */
    permission: SnapshotStore<PermissionSettingsState>
  }
  /** Load the descriptor when the row first renders. */
  load: () => Promise<void>
  /** Persist one advertised preset. */
  select: (preset: string) => Promise<void>
}

/** Full component props. */
export type PermissionRowProps =
  PropsRuntime<'settings.general.group.display.item'>
  & PropsLocale<'settings.permission'>
  & InjectFace<PermissionRowInjected>

/**
 * Render the new-session Permission default selector.
 * @param props - composed slot props.
 * @returns the row, or null when the host does not expose permission settings.
 */
export function PermissionRow({ load, select, usePermission, t }: PermissionRowProps) {
  const state = usePermission(snapshot => snapshot)
  const [open, setOpen] = useState(false)
  const [confirmingFullAccess, setConfirmingFullAccess] = useState(false)
  const [acknowledged, setAcknowledged] = useState(false)

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (state.writable && state.status !== 'unavailable') return
    setOpen(false)
    setAcknowledged(false)
    setConfirmingFullAccess(false)
  }, [state.status, state.writable])

  const closeMenu = useCallback(() => { setOpen(false) }, [])
  const selectPreset = useCallback((id: string): void => {
    setOpen(false)
    if (id === state.currentValue) return
    if (id === FULL_ACCESS_PRESET) {
      setAcknowledged(false)
      setConfirmingFullAccess(true)
      return
    }
    void select(id)
  }, [select, state.currentValue])
  const cancelFullAccess = useCallback((): void => {
    setAcknowledged(false)
    setConfirmingFullAccess(false)
  }, [])
  const confirmFullAccess = useCallback((): void => {
    setAcknowledged(false)
    setConfirmingFullAccess(false)
    void select(FULL_ACCESS_PRESET)
  }, [select])

  if (state.status === 'unavailable') return null
  const selected = state.options.find(option => option.id === state.currentValue)
  const busy = state.status === 'loading' || state.status === 'saving' || confirmingFullAccess
  const optionLabel = (option: PermissionSettingsState['options'][number]): string =>
    displayPermissionPreset(option.id, option.label, t)
  const label = selected !== undefined ? optionLabel(selected) : (busy ? t('loading') : t('unavailable'))
  const description: string = state.error ?? t('description')

  const buttonHandlers = { onClick: () => { setOpen(value => !value) } }
  return (
    <>
      <div className="flex items-center justify-between gap-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium leading-5 text-foreground">{t('title')}</div>
          <div className={state.error === null ? 'mt-1 text-[13px] leading-5 text-muted-foreground' : 'mt-1 text-[13px] leading-5 text-destructive'} role={state.error === null ? undefined : 'alert'}>{description}</div>
        </div>
        <DropdownMenu open={open} modal={false}>
          <MenuNavigation
            open={open}
            onClose={closeMenu}
            items={state.options.map(option => ({ id: option.id, label: optionLabel(option) }))}
            selectedId={state.currentValue}
            onSelect={selectPreset}
            align="end"
            portal
            anchor={(
              <UiButton variant="outline" size="sm"
                type="button"
                className="inline-flex shrink-0 items-center gap-1.5 disabled:cursor-not-allowed disabled:opacity-50 font-normal"
                aria-haspopup="menu"
                aria-expanded={open}
                disabled={busy || !state.writable || state.options.length === 0}
                {...buttonHandlers}
              >
                {label}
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
      <RiskConfirmation
        open={confirmingFullAccess}
        title={t('confirm.title')}
        description={t('confirm.description')}
        acknowledgeLabel={t('confirm.acknowledge')}
        cancelLabel={t('confirm.cancel')}
        closeLabel={t('close')}
        confirmLabel={t('confirm.enable')}
        acknowledged={acknowledged}
        disabled={!state.writable || state.status === 'saving'}
        onAcknowledgedChange={setAcknowledged}
        onCancel={cancelFullAccess}
        onConfirm={confirmFullAccess}
      />
    </>
  )
}

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** Permission row copy. */
    'settings.permission': PermissionSettingsKey
  }
}
