/** The authenticated device directory and its device-specific sign-out confirmations. */
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import {
  DialogContent, Dialog, DialogFooter, DialogHeader, DialogTitle, UiButton, IconGlobeOutlineRegular, IconRemoteConnectionOutlineRegular,
  isBehindModal,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { LocaleSnapshot } from '@deepseek-ai/dsh-client-locale/client'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { InjectFace, PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { DeviceInfo } from '@deepseek-ai/dsh-device-hub/types'
import type {} from '@deepseek-ai/dsh-device-hub/client'
import type { DeviceOperationsFace } from './device-operations.ts'
import type {} from './device-locales.ts'
import type { RemoteConnectionExtensionProps } from './slots.ts'

type Copy = PropsLocale<'remoteDevices'>
type Props = Copy & Pick<RemoteConnectionExtensionProps, 'useResource'>
  & Pick<InjectFace<DeviceOperationsFace>, 'useDeviceLogout' | 'logoutDevice'>
  & InjectFace<{ hooks: { locale: ObservableSnapshot<LocaleSnapshot> } }>

const platforms = new Map([
  ['macos', 'macOS'], ['ios', 'iOS'], ['android', 'Android'], ['windows', 'Windows'], ['linux', 'Linux'], ['chromeos', 'Chrome OS'],
])

function identity(device: DeviceInfo, t: Copy['t']) {
  const { model, browser } = device
  const platform = device.platform && (platforms.get(device.platform) ?? device.platform)
  const kind = t(device.kind === 'phone' || device.kind === 'browser' || device.kind === 'desktop' ? device.kind : 'unknownDevice')
  if (model !== undefined) return model
  if (browser && platform) return t('browserOnPlatform', { browser: browser.name, platform })
  if (browser) return browser.name
  if (platform) return t('kindOnPlatform', { kind, platform })
  return kind
}

function presenceOf(states: DeviceInfo['states']) {
  const [admission] = states
  if (states.length === 1 && admission?.source === 'dsh/admission') {
    if (admission.status === 'pending') return 'pairing'
    if (admission.status === 'preparing') return 'waitingForConnection'
  }
  if (states.some(state => state.source === 'dsh/gateway' && state.status === 'live')) return 'live'
  return states.length > 0 && states.every(state => state.source === 'dsh/gateway' && state.status === 'disconnected')
    ? 'disconnected' : 'unknownPresence'
}

function preventRepeat(event: KeyboardEvent) {
  if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault()
}

/**
 * Show device information, connection state and available sign-out actions in Remote connection settings.
 * @param props - Directory reader, device operations and active locale supplied by the client.
 * @returns The device list, loading indicator, or directory read error.
 */
export function DeviceSection({ useResource, useDeviceLogout, logoutDevice, useLocale, t }: Props) {
  const title = useId()
  const order = useId()
  const [retry, setRetry] = useState(0)
  const directory = useResource<'device-hub'>(`dsh-resource://device-hub/devices?retry=${String(retry)}`)
  const list = directory.status === 'live' ? directory.value : undefined
  const available = useDeviceLogout(state => state.available)
  const pending = useDeviceLogout(state => state.pending)
  const locale = useLocale(state => state.active)
  const date = useMemo(() => new Intl.DateTimeFormat(locale, {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }), [locale])
  const currentId = list?.currentDeviceId
  const devices = useMemo(() => list?.devices.toSorted((a, b) =>
    Number(b.id === currentId) - Number(a.id === currentId) ||
    (b.lastLoginAt ?? -Infinity) - (a.lastLoginAt ?? -Infinity)), [list, currentId])
  const heading = useRef<HTMLHeadingElement>(null)
  const section = useRef<HTMLElement>(null)
  const retryFocus = useRef(false)
  const reloadDevices = useCallback(() => {
    retryFocus.current = true
    heading.current?.focus()
    setRetry(value => value + 1)
  }, [])
  useEffect(() => {
    if (!retryFocus.current || directory.status === 'loading') return
    if (heading.current === document.activeElement) {
      const target = section.current?.querySelector<HTMLElement>('button:enabled') ?? section.current?.querySelector<HTMLElement>('li[tabindex]')
      target?.focus()
    }
    retryFocus.current = false
  }, [directory.status])

  if (devices?.length === 0) return null
  return <section ref={section} className="@container/devices flex flex-col w-full min-w-0 text-foreground gap-3 [--identity-indent:26px]" aria-labelledby={title}>
    <h3 ref={heading} id={title} className="m-0 text-sm leading-5.5 font-medium" tabIndex={-1}>{t('title')}</h3>
    {directory.status === 'loading' && <div role="status" aria-label={t('loading')} aria-busy="true" className="min-w-0 border-0 border-t border-solid border-t-border @max-[552px]/devices:[--identity-indent:23px]">
      <div className="grid [grid-template:'icon_name'_22px_'._record'_18px_/_var(--identity-indent)_minmax(0,1fr)] gap-y-1 gap-x-0 pt-3 pb-[14px] [&_i]:self-center [&_i]:h-2.5 [&_i]:rounded [&_i]:bg-muted [&_i:nth-child(1)]:[grid-area:icon] [&_i:nth-child(1)]:size-4 [&_i:nth-child(2)]:[grid-area:name] [&_i:nth-child(2)]:w-[min(220px,100%)] [&_i:nth-child(3)]:[grid-area:record] [&_i:nth-child(3)]:w-[min(160px,100%)]" aria-hidden="true"><i /><i /><i /></div>
    </div>}
    {(directory.status === 'failed' || directory.status === 'none') && <div className="min-w-0 border-0 border-t border-solid border-t-border flex items-center justify-between flex-wrap gap-3 py-4">
      <p className="m-0 text-sm leading-5 [overflow-wrap:anywhere] text-muted-foreground" role="alert">{t('loadFailed')}</p>
      <UiButton type="button" variant="outline" size="sm" className="hover:not-disabled:bg-clip-padding [@media(pointer:coarse)]:relative [@media(pointer:coarse)]:after:content-[''] [@media(pointer:coarse)]:after:absolute [@media(pointer:coarse)]:after:inset-x-0 [@media(pointer:coarse)]:after:-inset-y-2" onClick={reloadDevices}>{t('reload')}</UiButton>
    </div>}
    {devices && <div className="min-w-0 border-0 border-t border-solid border-t-border @max-[552px]/devices:[--identity-indent:23px]">
      <p className="sr-only" id={order}>{t('order')}</p>
      <ul key={list?.hostId} className="m-0 p-0 list-none" role="list" aria-label={t('list')} aria-describedby={order}>
        {devices.map(device => <DeviceRow key={device.id} device={device} current={device.id === currentId}
          canLogout={available && currentId != null && currentId !== device.id} pending={pending.has(device.id)}
          heading={heading} t={t} date={date} logoutDevice={logoutDevice} />)}
      </ul>
    </div>}
  </section>
}

type RowProps = Copy & {
  device: DeviceInfo
  current: boolean
  heading: RefObject<HTMLHeadingElement | null>
  canLogout: boolean
  pending: boolean
  date: Intl.DateTimeFormat
  logoutDevice: Props['logoutDevice']
}

function DeviceRow({ device, current, canLogout: hasLogoutAccess, pending, heading, t, date, logoutDevice }: RowProps) {
  const id = useId()
  const row = useRef<HTMLLIElement>(null)
  const bindRow = useCallback((item: HTMLLIElement | null) => {
    const previous = row.current
    row.current = item
    // The ref detaches before DOM removal, while the row can still own focus.
    if (item !== null || !previous?.contains(previous.ownerDocument.activeElement)) return
    const fallback = heading.current
    if (fallback?.isConnected && !isBehindModal(fallback)) fallback.focus()
  }, [heading])
  const button = useRef<HTMLButtonElement>(null)
  const [confirming, setConfirming] = useState(false)
  const name = identity(device, t)
  const showConfirmation = useCallback(() => { setConfirming(true) }, [])
  const closeConfirmation = useCallback(() => { setConfirming(false) }, [])
  const confirmLogout = useCallback(() => {
    setConfirming(false)
    void logoutDevice(device.id, name)
  }, [logoutDevice, device.id, name])
  const presence = presenceOf(device.states)
  const canLogout = hasLogoutAccess && presence !== 'pairing'
  const login = device.lastLoginAt === undefined ? null : new Date(device.lastLoginAt)
  if (confirming && !canLogout) setConfirming(false)
  const Icon = device.kind === 'phone' ? IconRemoteConnectionOutlineRegular : IconGlobeOutlineRegular
  useEffect(() => {
    if (!confirming) return
    const trigger = button.current
    const item = row.current
    return () => {
      if (trigger?.isConnected && !trigger.disabled) return
      const fallback = item?.isConnected ? item : heading.current
      if (fallback && !isBehindModal(fallback)) fallback.focus()
    }
  }, [confirming, heading])

  useEffect(() => {
    if (!pending && row.current === document.activeElement) button.current?.focus({ preventScroll: true })
  }, [pending])

  return <li className="grid [grid-template:'details_action'_auto_'record_action'_auto_/_minmax(0,1fr)_auto] gap-x-4 @max-[552px]/devices:gap-x-3 pt-3 pb-[14px] not-first:relative not-first:before:content-[''] not-first:before:absolute not-first:before:top-0 not-first:before:[inset-inline:var(--identity-indent)_0] not-first:before:border-0 not-first:before:border-t not-first:before:border-solid not-first:before:border-t-border focus-visible:rounded-sm focus-visible:outline-offset-4" tabIndex={-1} ref={bindRow} aria-labelledby={id} aria-describedby={`${id}-presence`}>
    <div className="[grid-area:details] grid [grid-template-columns:var(--identity-indent)_minmax(0,1fr)]">
      <Icon size={16} aria-hidden="true" className="mt-[3px]" />
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-y-0.5 gap-x-2">
          <span className="text-sm leading-5.5 font-medium [overflow-wrap:anywhere] text-balance" id={id}>{name}</span>
          <span id={`${id}-presence`} className="inline-flex items-center text-xs leading-4.5 text-muted-foreground rounded-sm px-1.5 whitespace-nowrap bg-secondary before:content-[''] before:flex-none before:size-1 before:me-1.5 before:rounded-full  before:bg-current data-[live]:text-[color-mix(in_srgb,var(--color-green-500)_48%,var(--foreground))] data-[live]:bg-[color-mix(in_oklab,_var(--color-green-500)_10%,_transparent)]" data-live={presence === 'live' || undefined}>{t(presence)}</span>
          {current && <span className="text-xs leading-4.5 rounded-sm px-1.5 whitespace-nowrap text-[color-mix(in_srgb,var(--primary)_70%,var(--foreground))] bg-secondary">{t('current')}</span>}
        </div>
      </div>
    </div>
    {canLogout && <UiButton type="button" variant="outline" size="sm" ref={button} className="[grid-area:action] place-self-center justify-self-end min-w-16 whitespace-nowrap hover:not-disabled:bg-clip-padding [@media(pointer:coarse)]:relative [@media(pointer:coarse)]:after:content-[''] [@media(pointer:coarse)]:after:absolute [@media(pointer:coarse)]:after:inset-x-0 [@media(pointer:coarse)]:after:-inset-y-2"
      aria-label={t('actionFor', { action: t('logout'), name })}
      aria-describedby={`${id}-presence`} disabled={pending} aria-busy={pending || undefined}
      onKeyDown={preventRepeat} onClick={showConfirmation}>{t('logout')}</UiButton>}
    {login && Number.isFinite(login.getTime()) && <dl className="[grid-area:record] flex flex-wrap items-baseline min-w-0 gap-y-0 gap-x-1.5 mt-1 mb-0 mx-0 ps-[var(--identity-indent)] text-xs leading-4.5 text-muted-foreground [&_dt]:whitespace-nowrap [&_time]:whitespace-nowrap [&_dd]:m-0 [&_dd]:tabular-nums"><dt>{t('recent')}</dt>
      <dd><time dateTime={login.toISOString()}>{date.format(login)}</time></dd>
    </dl>}
    {confirming && <Dialog open onOpenChange={closeConfirmation}>
      <DialogContent aria-label={t('confirm.logout', { name })} aria-describedby={undefined} closeLabel={t('close')} backdropBlur={false} onKeyDownCapture={preventRepeat} className="flex max-h-[calc(100dvh-48px)] flex-col overflow-hidden max-h-full overflow-auto [&_h2]:[overflow-wrap:anywhere] [&_h2]:text-balance [@media(pointer:coarse)]:[&_button:not([aria-label])]:min-h-11">
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
          <DialogHeader className="pr-6">
            <DialogTitle>{t('confirm.logout', { name })}</DialogTitle>
          </DialogHeader>
          <div>
            <p id={`${id}-impact`} className="m-0 text-sm leading-5 [overflow-wrap:anywhere] text-muted-foreground">{t('impact.logout')}</p>
          </div>
        </div>
        <DialogFooter>
          <UiButton type="button" variant="outline" data-modal-autofocus aria-describedby={`${id}-impact`}
            onClick={closeConfirmation}>{t('cancel')}</UiButton>
          <UiButton type="button"  disabled={pending} onClick={confirmLogout}>{t('logout')}</UiButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>}
  </li>
}
