import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import clsx from 'clsx'
import {
  MenuNavigation, DropdownMenu, UiButton, IconChevronDownOutlineRegular, PermissionIconAutoReviewMedium, PermissionIconAutoReviewRegular,
  PermissionIconFullAccessMedium, PermissionIconFullAccessRegular, PermissionIconReadOnlyMedium, PermissionIconReadOnlyRegular,
  PermissionIconWorkspaceWriteMedium, PermissionIconWorkspaceWriteRegular, RiskConfirmation, DropdownMenuContent, DropdownMenuTrigger } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { MenuEntry } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type {
  HostObservable, InjectFace, PropsLocale, PropsRuntime,
} from '@deepseek-ai/dsh-client-ui-slots/client'
import type { PresetOption } from '@deepseek-ai/dsh-permission-presets/client'
// Type-only: pulls the conversation-owned permission slot declaration and
// the standard session projection hook into this package's Client face.
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { PermissionCatalogState } from './catalog.ts'
import { PERMISSION_ACCESS_NS } from './locales.ts'
import {
  AUTO_REVIEW_PRESET as AUTO_REVIEW,
  displayPermissionPreset,
  FULL_ACCESS_PRESET as FULL_ACCESS,
} from './presentation.ts'

const TRIGGER_CLASS = 'inline-flex h-7 min-w-0 max-w-[220px] items-center gap-1 pr-1 pl-3 disabled:cursor-default'
const TRIGGER_ICON_CLASS = 'inline-flex flex-none [&_svg]:size-4'
const TRIGGER_LABEL_CLASS = 'min-w-0 truncate'
const OPTION_LABEL_CLASS = 'inline-flex min-w-0 max-w-full items-center gap-1'
const OPTION_LABEL_TEXT_CLASS = 'min-w-0 truncate'
const BADGE_CLASS = 'flex-none text-xs font-medium leading-[10px] tracking-[0.2px] text-muted-foreground'
const CHEVRON_CLASS = 'inline-flex flex-none text-muted-foreground transition-transform duration-120 ease-out'

/* Permission glyphs follow currentColor so the trigger and menu rows tint the
   shared product artwork with their own text color. */

const permissionGlyphs = new Map<string, { menu: ReactNode; trigger: ReactNode }>([
  ['read-only', { menu: <PermissionIconReadOnlyRegular />, trigger: <PermissionIconReadOnlyMedium /> }],
  ['workspace-write', { menu: <PermissionIconWorkspaceWriteRegular />, trigger: <PermissionIconWorkspaceWriteMedium /> }],
  [FULL_ACCESS, { menu: <PermissionIconFullAccessRegular />, trigger: <PermissionIconFullAccessMedium /> }],
  [AUTO_REVIEW, { menu: <PermissionIconAutoReviewRegular />, trigger: <PermissionIconAutoReviewMedium /> }],
])

/** Glyph for a permission value and surface; host-configured names outside the design set get none. */
function permissionGlyph(value: string, surface: 'menu' | 'trigger'): ReactNode | undefined {
  return permissionGlyphs.get(value)?.[surface]
}

function permissionLabel(
  value: string,
  name: string,
  t: PermissionSelectProps['t'],
): string {
  if (value === AUTO_REVIEW) return t('auto.label')
  return displayPermissionPreset(value, name, key => t(key))
}

function optionBadge(value: string, t: PermissionSelectProps['t']): string | undefined {
  return value === AUTO_REVIEW ? t('auto.badge') : undefined
}

/** Resolve locale-owned copy for the shipped Auto option; preserve host copy for other presets. */
function optionDescription(
  option: PresetOption,
  t: PermissionSelectProps['t'],
): string | undefined {
  return option.value === AUTO_REVIEW ? t('auto.description') : option.description
}

/** Business face injected by the permission package's slot registration. */
export interface PermissionSelectInjected {
  hooks: {
    /** One process catalog shared with the slash popup. */
    permissionCatalog: HostObservable<PermissionCatalogState>
  }
  /** Submit one current-session preset through the existing command writer. */
  select: (preset: string) => Promise<boolean>
}

/** Complete props derived from the conversation slot, injected hooks, and locale. */
export type PermissionSelectProps =
  PropsRuntime<'conversation.input.permission'>
  & InjectFace<PermissionSelectInjected>
  & PropsLocale<typeof PERMISSION_ACCESS_NS>

export function PermissionSelect({
  locked, select, usePermissionCatalog, useProjection, t,
}: PermissionSelectProps) {
  const selection = useProjection('permissions')
  const catalog = usePermissionCatalog(state => state.value)
  const [pick, setPick] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [confirmation, setConfirmation] = useState<string | null>(null)
  const [acknowledged, setAcknowledged] = useState(false)

  useEffect(() => {
    if (!locked && selection !== undefined && catalog !== null
      && (confirmation === null || catalog.options.some(option => option.value === confirmation))) return
    setOpen(false)
    setAcknowledged(false)
    setConfirmation(null)
  }, [catalog, confirmation, locked, selection])

  const submit = useCallback((id: string): void => {
    setPick(id)
    void select(id)
      .catch(() => false)
      .then(() => { setPick(null) })
  }, [select])

  const closeConfirmation = useCallback((): void => {
    setAcknowledged(false)
    setConfirmation(null)
  }, [])

  // The dialog opens only for the two presets that need a risk acknowledgement.
  const confirmationPreset = confirmation === AUTO_REVIEW ? AUTO_REVIEW : FULL_ACCESS
  const confirmSelection = useCallback((): void => {
    closeConfirmation()
    submit(confirmationPreset)
  }, [closeConfirmation, confirmationPreset, submit])

  const closeMenu = useCallback((): void => { setOpen(false) }, [])

  const choose = useCallback((id: string): void => {
    /* v8 ignore next -- the menu renders only after the selection and catalog load */
    if (selection === undefined) return
    setOpen(false)
    if (id === selection.currentValue) return
    if (id === FULL_ACCESS || id === AUTO_REVIEW) {
      setAcknowledged(false)
      setConfirmation(id)
      return
    }
    submit(id)
  }, [selection, submit])
  if (selection === undefined || catalog === null) return null

  const currentValue = pick !== null && catalog.options.some(option => option.value === pick)
    ? pick : selection.currentValue
  const current = catalog.options.find(option => option.value === currentValue)
  const currentLabel = current === undefined
    ? permissionLabel(currentValue, currentValue, t)
    : permissionLabel(current.value, current.name, t)
  const busy = pick !== null || confirmation !== null

  const items: MenuEntry[] = catalog.options.map((option) => {
    const icon = permissionGlyph(option.value, 'menu')
    const label = permissionLabel(option.value, option.name, t)
    const badge = optionBadge(option.value, t)
    return {
      id: option.value,
      label: badge === undefined
        ? label
        : (
          <span className={OPTION_LABEL_CLASS} aria-label={`${label} ${badge}`}>
            <span className={OPTION_LABEL_TEXT_CLASS}>{label}</span>
            <span className={BADGE_CLASS}>{badge}</span>
          </span>
        ),
      ...icon === undefined ? {} : { icon },
    }
  })


  const confirmationTitle = confirmation === AUTO_REVIEW
    ? t('auto.confirm.title')
    : t('confirm.title')
  const confirmationDescription = confirmation === AUTO_REVIEW
    ? t('auto.confirm.description')
    : t('confirm.description')
  const confirmationAcknowledge = confirmation === AUTO_REVIEW
    ? t('auto.confirm.acknowledge')
    : t('confirm.acknowledge')
  const confirmationEnable = confirmation === AUTO_REVIEW
    ? t('auto.confirm.enable')
    : t('confirm.enable')

  const triggerGlyph = permissionGlyph(currentValue, 'trigger')

  const modeHandlers = { onClick: () => { setOpen(!open) } }
  return (
    <>
      <DropdownMenu open={open} modal={false}>
        <MenuNavigation
          open={open}
          items={items}
          selectedId={currentValue}
          onSelect={choose}
          onClose={closeMenu}
          side="top"
          portal
          anchor={
            <UiButton variant="ghost" size="sm"
              type="button"
              className={TRIGGER_CLASS}
              aria-label={t('mode', { name: currentLabel })}
              title={current === undefined ? undefined : optionDescription(current, t)}
              disabled={locked || busy}
              {...modeHandlers}
            >
              {triggerGlyph !== undefined && (
                <span className={TRIGGER_ICON_CLASS} aria-hidden>{triggerGlyph}</span>
              )}
              <span className={clsx(TRIGGER_LABEL_CLASS, triggerGlyph !== undefined && '@max-[460px]:hidden')}>{currentLabel}</span>
              <span className={clsx(CHEVRON_CLASS, open && 'rotate-180')} aria-hidden>
                <IconChevronDownOutlineRegular />
              </span>
            </UiButton>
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
      {confirmation !== null && (
        <RiskConfirmation
          open
          title={confirmationTitle}
          description={confirmationDescription}
          acknowledgeLabel={confirmationAcknowledge}
          cancelLabel={t('confirm.cancel')}
          closeLabel={t('close')}
          confirmLabel={confirmationEnable}
          acknowledged={acknowledged}
          disabled={locked}
          onAcknowledgedChange={setAcknowledged}
          onCancel={closeConfirmation}
          onConfirm={confirmSelection}
        />
      )}
    </>
  )
}
