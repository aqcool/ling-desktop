/** The sidebar trigger opens a full-window settings page. Section plugins own their content. */
import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type {} from '@deepseek-ai/dsh-client-ui-responsive/client'
import clsx from 'clsx'
import {
  TooltipContent, TooltipTrigger, UiTooltip, UiButton, InputGroup, InputGroupInput, InputGroupAddon, ConnectionIndicator,
  Dialog, DialogTitle, DialogContent, preservePanelFocus, IconAgentPresetOutlineMedium,
  IconCloseOutlineRegular, IconDataOutlineMedium, IconKeyboardOutlineMedium, IconSearchOutlineMedium, IconGaugeOutlineMedium,
  IconRemoteConnectionOutlineMedium, IconSettingsOutlineMedium, IconUserOutlineMedium,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ConnectionIndicatorState } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { SettingsRootComponentProps, SettingsSectionRow } from './shell-contract.ts'
import css from './SettingsRoot.styles.ts'
import { DesktopUpdateIndicator } from './DesktopUpdateIndicator.tsx'

const RECOVERY_CONFIRMATION_MS = 2_000

/** Minimum visible time for the connecting pill; shorter attempts read as flicker. */
const CONNECTING_MIN_VISIBLE_MS = 800

/** Nav glyph by section id; unknown ids fall back to the settings gear. */
function navIcon(id: string) {
  if (id === 'account' || id === 'personalization') return <IconUserOutlineMedium size={16} />
  if (id === 'appearance') return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M12 2a10 10 0 1 0 0 20c1.5 0 2-1.5 1.2-2.5C11.6 17 13 14 16 14h3c2 0 3-1.3 3-3C22 6 17 2 12 2Z" />
      <path strokeLinecap="round" strokeWidth="2.8" d="M6.5 12h0M9 7.5h0M14 7h0M18 10h0" />
    </svg>
  )
  if (id === 'models') return <IconDataOutlineMedium size={16} />
  if (id === 'shortcuts') return <IconKeyboardOutlineMedium size={16} />
  if (id === 'agent-presets') return <IconAgentPresetOutlineMedium size={16} />
  if (id === 'token-usage') return <IconGaugeOutlineMedium size={16} />
  if (id === 'remote-connection') return <IconRemoteConnectionOutlineMedium size={16} />
  return <IconSettingsOutlineMedium size={16} />
}

function navGroup(id: string | undefined) {
  if (id === 'account' || id === 'general' || id === 'appearance' || id === 'models' || id === 'shortcuts') return 'nav.basic'
  if (id === 'personalization' || id === 'agent-presets') return 'nav.agent'
  if (id === 'token-usage') return 'nav.data'
  return 'nav.extensions'
}

type PanelProps = {
  t: SettingsRootComponentProps['t']
  searchable: boolean
  rows: readonly SettingsSectionRow[]
  renderSlot: SettingsRootComponentProps['renderSlot']
  renderFactorySlot: SettingsRootComponentProps['renderFactorySlot']
  activeId: string | undefined
  onSelect: (id: string) => void
  onClose: () => void
}

function SettingsPanel({ t, searchable, rows, renderSlot, renderFactorySlot, activeId, onSelect, onClose }: PanelProps) {
  // Opened without a requested section, the panel shows the first row and keeps showing that section when another
  // row registers ahead of it, as the account section does once a sign-in completes.
  const [openedOn] = useState(() => rows[0]?.id)
  const wanted = activeId ?? openedOn
  // Entries can unmount underneath the wanted id, so the render-time
  // projection falls back to the first row when the id is gone.
  const active = rows.find(r => r.id === wanted)?.id ?? rows[0]?.id
  const [search, setSearch] = useState('')
  const query = searchable ? search.trim().toLowerCase() : ''
  const visible = query ? rows.filter(row => row.label.toLowerCase().includes(query)) : rows
  const titleId = useId()

  // Portalled beside #root like the Modal primitive: a covering surface mounted
  // inside the root would precede the columns' chrome in document order, so a
  // chrome row that declares window drag after it would override its subtraction.
  const handleSearchChange = useCallback<NonNullable<React.ComponentProps<typeof InputGroupInput>['onChange']>>((event) => { setSearch(event.currentTarget.value) }, [setSearch])
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent tabIndex={-1} showCloseButton={false}
        aria-describedby={undefined} onPointerDownOutside={preservePanelFocus}
        overlayProps={{ className: 'bg-transparent' }}
        data-shortcut-modal="settings" className={`${css.overlay} ${css.panel} max-w-none translate-x-0 translate-y-0 gap-0 rounded-none border-0 px-0 pb-0 sm:max-w-none`} aria-modal="true" aria-labelledby={titleId}>
        <div className={css.dragBand} data-window-drag aria-hidden="true" />
        <div className={css.navTitle} tabIndex={-1} data-modal-autofocus={active === undefined ? '' : undefined}>
          <DialogTitle asChild><span id={titleId} className={css.titleText}>{renderSlot('settings.header', {})}</span></DialogTitle>
          <UiButton variant="ghost" size="sm" type="button" className={css.back} onClick={onClose} title={t('backToWorkspace')}>
            <span aria-hidden="true">←</span>
            <span className={css.navLabel}>{t('backToWorkspace')}</span>
          </UiButton>
        </div>
        <nav className={css.nav}>
          {searchable && (
            <InputGroup className="mx-[calc(var(--dsh-sidebar-inline-padding)+var(--dsh-sidebar-paint-inset))] mb-4 w-auto shrink-0">
              <InputGroupAddon align="inline-start">
                <IconSearchOutlineMedium className="size-4" />
              </InputGroupAddon>
              <InputGroupInput type="search" aria-label={t('nav.search')} placeholder={t('nav.search')}
                className="font-normal" value={search} onChange={handleSearchChange} />
            </InputGroup>
          )}
          <div className={css.navList}>
            {query && !visible.length && <span className={css.groupTitle}>{t('nav.noResults')}</span>}
            {visible.map((row, index) => {
              const buttonHandlers = {
                onFocus: (event) => { event.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' }) },
                onClick: () => { onSelect(row.id) },
              } satisfies React.ComponentProps<typeof UiButton>
              return (
                <Fragment key={row.id}>
                  {(index === 0 || navGroup(visible[index - 1]?.id) !== navGroup(row.id)) && (
                    <span className={css.groupTitle}>{t(navGroup(row.id))}</span>
                  )}
                  <UiButton variant="ghost" size="sm"
                    title={row.label}
                    type="button"
                    className={clsx(css.navCell, row.id === active && css.active)}
                    aria-current={row.id === active ? 'true' : undefined}
                    data-modal-autofocus={row.id === active ? '' : undefined}
                    {...buttonHandlers}
                  >
                    <span className={css.navIcon} aria-hidden="true">
                      {renderSlot('settings.section.icon', { size: 16, active: row.id === active }, {
                        only: row.id, fallback: navIcon(row.id),
                      })}
                    </span>
                    <span className={css.navLabel}>{row.label}</span>
                  </UiButton>
                </Fragment>
              )
            })}
          </div>
        </nav>
        <div className={css.content}>
          <div className={css.header} data-window-drag-controls>
            <div className={css.actions}>{renderSlot('settings.action', {})}</div>
            <UiButton variant="ghost" size="icon-sm" type="button" className={css.close} onClick={onClose}>
              <IconCloseOutlineRegular size={14} />
              <span className={css.hiddenLabel}>{renderSlot('settings.close', {})}</span>
            </UiButton>
          </div>
          <div key={active} className={css.options}>
            <div className={css.page}>
              {active !== undefined && renderFactorySlot('settings.section.view', { id: active, close: onClose })}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/**
 * Render the settings trigger and panel.
 * @param props - composed slot props (contract/slots.ts).
 * @returns the settings shell element tree.
 */
export function SettingsRoot(props: SettingsRootComponentProps) {
  const {
    wide, reconnect, useMediaQuery, useConnectionState, useSections, useOnboardingSteps, useSessions, renderSlot, renderFactorySlot, t,
    useDesktopUpdate, openDesktopUpdate, useStore, actions, useShortcuts, useDocumentPortal,
  } = props
  const Portal = useDocumentPortal()
  const { open, activeId } = useStore(state => state)
  const shortcut = useShortcuts(rows => rows.find(row => row.id === 'settings.open'))
  const { close, openSection } = actions
  const [requestedOnboarding, setRequestedOnboarding] = useState<string | undefined>()
  const [completedOnboarding, setCompletedOnboarding] = useState<ReadonlySet<string>>(() => new Set())
  const [showRecovery, setShowRecovery] = useState(false)
  const [holdConnecting, setHoldConnecting] = useState(false)
  const connectingShownAt = useRef<number | undefined>(undefined)

  // The ledger tick keeps the nav rows fresh: registrants re-register with
  // freshly localized text on locale change, and the trigger/header/close
  // seats re-render through their own outlets' subscriptions.
  const rows = useSections(s => s)
  const searchable = useMediaQuery('(min-width: 1024px)')
  const desktopUpdate = useDesktopUpdate(state => state)
  const connectionState = useConnectionState(state => state)
  const previousConnectionState = useRef(connectionState)
  const onboardingSteps = useOnboardingSteps(s => s)
  const onboardingActive = useSessions((state) => {
    const main = Object.values(state.byId)
      .find(session => (session.retainedBy.mainView ?? 0) > 0)
    return state.phase === 'ready' && (main === undefined || main.blank)
  })
  const onboardingStep = requestedOnboarding !== undefined
    ? onboardingSteps.find(step => step.id === requestedOnboarding)
    : onboardingActive
      ? onboardingSteps.find(step => !completedOnboarding.has(step.id))
      : undefined

  useEffect(() => {
    if (onboardingActive) return
    setCompletedOnboarding(new Set())
  }, [onboardingActive])

  const onboardingStepSeen = useRef(onboardingStep)
  // An onboarding step owns the viewport and marks `#root` inert. The panel portals
  // beside `#root`, outside that mark, so a step that appears while the panel is open
  // takes the panel down rather than leaving it focusable behind the onboarding mask.
  useEffect(() => {
    const appeared = onboardingStepSeen.current === undefined && onboardingStep !== undefined
    onboardingStepSeen.current = onboardingStep
    if (appeared && open) close()
  }, [onboardingStep, open, close])

  useLayoutEffect(() => {
    const previous = previousConnectionState.current
    previousConnectionState.current = connectionState
    if (connectionState !== 'connected') {
      setShowRecovery(false)
      return
    }
    if (previous !== 'disconnected' && previous !== 'connecting') return
    setShowRecovery(true)
  }, [connectionState])

  // The confirmation window starts when the recovered pill becomes visible,
  // which the connecting minimum-visible hold can delay past the transition.
  useLayoutEffect(() => {
    if (!showRecovery || holdConnecting) return
    const timeout = window.setTimeout(() => { setShowRecovery(false) }, RECOVERY_CONFIRMATION_MS)
    return () => { window.clearTimeout(timeout) }
  }, [showRecovery, holdConnecting])

  useLayoutEffect(() => {
    if (connectionState === 'connecting') {
      connectingShownAt.current = Date.now()
      return
    }
    const shownAt = connectingShownAt.current
    if (shownAt === undefined) return
    connectingShownAt.current = undefined
    const remaining = CONNECTING_MIN_VISIBLE_MS - (Date.now() - shownAt)
    if (remaining <= 0) return
    setHoldConnecting(true)
    const timeout = window.setTimeout(() => { setHoldConnecting(false) }, remaining)
    return () => {
      window.clearTimeout(timeout)
      setHoldConnecting(false)
    }
  }, [connectionState])

  const completeOnboardingStep = useCallback((id: string) => {
    setRequestedOnboarding(undefined)
    setCompletedOnboarding((previous) => {
      if (previous.has(id)) return previous
      return new Set([...previous, id])
    })
  }, [])

  let connectionIndicator: ConnectionIndicatorState | undefined
  if (connectionState === 'connecting' || holdConnecting) {
    connectionIndicator = 'connecting'
  } else if (connectionState === 'disconnected') {
    connectionIndicator = 'disconnected'
  } else if (showRecovery) {
    connectionIndicator = 'recovered'
  }

  const openSettings = (sectionId?: string): void => {
    if (sectionId === undefined) actions.open()
    else actions.openSection(sectionId)
  }

  const triggerHandlers = { onClick: () => { actions.open() } }
  return (
    <>
      <div className={css.noticeRow} hidden={!wide}><div className={css.notice}>{renderSlot('settings.notice', { openSettings })}</div></div>
      <div className={clsx(css.triggerRow, !wide && css.railRow)}>
        {renderSlot('settings.launcher', {
          wide, settingsOpen: open, openSettings,
          ...(shortcut?.keys.length ? { settingsShortcut: { keys: shortcut.keys, aria: shortcut.aria } } : {}),
          openOnboarding: (id) => { close(); setRequestedOnboarding(id) },
        }, { fallback: <UiTooltip disabled={open}>
          <TooltipTrigger asChild>
            <UiButton variant="ghost" size={wide ? 'sm' : 'icon'}
              type="button"
              className={clsx(css.trigger, !wide && css.rail)}
              aria-label={t('trigger')}
              aria-keyshortcuts={shortcut?.aria}
              aria-haspopup="dialog"
              aria-expanded={open}
              {...triggerHandlers}
            >
              {renderSlot('settings.trigger', { wide })}
            </UiButton>
          </TooltipTrigger>
          <TooltipContent portal={false} shortcutKeys={shortcut?.keys}>{t('trigger')}</TooltipContent>
        </UiTooltip> })}
        <ConnectionIndicator
          state={wide && desktopUpdate.presentation?.phase !== 'installing' ? connectionIndicator : undefined}
          disconnectedLabel={t('connection.error')}
          connectingLabel={t('connection.connecting')}
          recoveredLabel={t('connection.connected')}
          reconnectActionLabel={t('connection.reconnect')}
          restartActionLabel={t('connection.restart')}
          onReconnect={reconnect}
        />
        <DesktopUpdateIndicator wide={wide} hidden={connectionIndicator !== undefined && desktopUpdate.presentation?.phase !== 'installing'}
          t={t} view={desktopUpdate} onOpen={openDesktopUpdate} />
      </div>
      {open && (
        <Portal>
          <SettingsPanel
            t={t}
            searchable={searchable}
            rows={rows}
            renderSlot={renderSlot}
            renderFactorySlot={renderFactorySlot}
            activeId={activeId}
            onSelect={actions.select}
            onClose={close}
          />
        </Portal>
      )}
      {/* Dialog chrome and `#root` inert ownership live inside each step's
          visible branch. A step still deciding (private facts loading)
          renders null, so nothing paints or blocks while it decides. */}
      {onboardingStep !== undefined && renderSlot('settings.onboarding', {
        stepId: onboardingStep.id,
        explicit: requestedOnboarding !== undefined,
        complete: () => { completeOnboardingStep(onboardingStep.id) },
        openSection,
      }, { only: onboardingStep.id })}
    </>
  )
}
