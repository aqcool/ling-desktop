/** Optional Electron status presentation; the native shell owns actions and Web owns visible copy. */
import {
  TooltipContent, TooltipTrigger, UiTooltip, UiButton, IconDownloadOutlineRegular, IconLoadingOutlineRegular,
  spinMotion,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { DesktopUpdateFailureKind, DesktopUpdatePresentation, DesktopUpdateView } from '../types.ts'
import type { SettingsRootInjected } from './shell-contract.ts'

type SettingsTranslate = PropsLocale<'settings'>['t']

const BUSY_PHASES: ReadonlySet<DesktopUpdatePresentation['phase']> = new Set([
  'checking', 'downloading', 'verifying', 'installing',
])

function updateCopy(state: DesktopUpdatePresentation, t: SettingsTranslate): { label: string; detail: string } {
  if (state.configurationError !== undefined) return { label: t('desktop.channel.unavailable'), detail: t(`desktop.update.configuration.${state.configurationError}`) }
  const labels: Readonly<Record<DesktopUpdatePresentation['phase'], string>> = {
    idle: '',
    checking: t('desktop.update.checking'),
    available: t('desktop.update.available'),
    downloading: t('desktop.update.progress', { percent: state.percent ?? 0 }),
    verifying: t('desktop.update.verifying'),
    installing: t('desktop.update.installing'),
    ready: t('desktop.update.ready'),
    error: t('desktop.update.retry'),
  }
  const label = labels[state.phase]
  if (state.phase === 'checking' || state.phase === 'verifying' || state.phase === 'installing') {
    return { label, detail: state.version ?? label }
  }
  if (state.phase === 'error') {
    const failures: Readonly<Record<DesktopUpdateFailureKind, string>> = {
      configuration: t('desktop.update.configurationFailed'),
      check: t('desktop.update.checkFailed'),
      'check-network': t('desktop.update.checkNetworkFailed'),
      download: t('desktop.update.downloadFailed'),
      'download-space': t('desktop.update.downloadSpaceFailed'),
      'download-permission': t('desktop.update.downloadPermissionFailed'),
      'download-busy': t('desktop.update.downloadBusyFailed'),
      'download-network': t('desktop.update.downloadNetworkFailed'),
      install: t('desktop.update.installFailed'),
      'install-network': t('desktop.update.installNetworkFailed'),
      'stop-failed': t('desktop.update.stopFailed'),
      'tasks-changed': t('desktop.update.tasksChanged'),
      'tasks-unavailable': t('desktop.update.tasksUnavailable'),
      'fullscreen-timeout': t('desktop.update.fullscreenTimeout'),
    }
    return { label, detail: failures[state.failure ?? 'install'] }
  }
  if (state.phase === 'downloading' && state.version !== undefined) {
    return { label, detail: t('desktop.update.downloadDetail', { percent: state.percent ?? 0, version: state.version }) }
  }
  return { label, detail: state.version === undefined
    ? label
    : t('desktop.update.versionDetail', { label, version: state.version }) }
}

/**
 * Render update status with connection-indicator geometry and brand-blue labels, including retries.
 * @param props - Connection priority, sidebar width, and localized bridge-failure copy.
 * @returns Desktop-only status beside the account button, or nothing in browsers.
 */
export function DesktopUpdateIndicator({ wide, hidden, t, view, onOpen }: {
  wide: boolean
  hidden: boolean
  t: SettingsTranslate
  view: DesktopUpdateView
  onOpen: () => void
}) {
  const { presentation: state, failed, opening } = view
  if (!wide || hidden || (!failed && (state === undefined || (state.phase === 'idle' && state.configurationError === undefined)))) return null
  const retryLabel = t('desktop.update.retry')
  const copy = state === undefined ? { label: retryLabel, detail: retryLabel } : updateCopy(state, t)
  const label = failed ? retryLabel : copy.label
  const error = failed || state?.phase === 'error' || state?.configurationError !== undefined
  const busy = opening || (state !== undefined && state.configurationError === undefined && BUSY_PHASES.has(state.phase))
  const disabled = opening || (busy && state?.phase !== 'downloading')
  const buttonHandlers = { onClick: () => { if (!disabled) onOpen() } }
  return <UiTooltip>
    <TooltipTrigger asChild>
      <UiButton variant="ghost" size="sm" type="button" className="inline-flex shrink-0 items-center gap-1.5 aria-disabled:cursor-default aria-disabled:opacity-70"
        aria-label={label} aria-disabled={disabled} {...buttonHandlers}>
        <span className="inline-flex size-3.5 shrink-0 items-center justify-center" aria-hidden="true">
          {error ? <span className="size-1.5 rounded-full bg-current" />
            : busy ? <IconLoadingOutlineRegular ref={spinMotion} size={14} /> : <IconDownloadOutlineRegular size={14} />}
        </span>
        <span className={!error && state?.phase === 'downloading' ? 'tabular-nums' : undefined}>{label}</span>
      </UiButton>
    </TooltipTrigger>
    <TooltipContent side="top" portal={false}>{failed ? retryLabel : copy.detail}</TooltipContent>
  </UiTooltip>
}

type BadgeProps = PropsRuntime<'sidebar.toggle.badge'> & PropsLocale<'settings'>
  & Pick<InjectFace<SettingsRootInjected>, 'useDesktopUpdate' | 'useConnectionState'>

/**
 * @param props - Framework-bound carrier and connection state.
 * @returns A non-interactive brand-blue notification on the sidebar expand button.
 */
export function DesktopUpdateBadge({ useDesktopUpdate, useConnectionState, t }: BadgeProps) {
  const { presentation: state, failed } = useDesktopUpdate(value => value)
  const connection = useConnectionState(value => value)
  if (((connection === 'disconnected' || connection === 'connecting') && state?.phase !== 'installing')
    || (!failed && (state === undefined || (state.phase === 'idle' && state.configurationError === undefined)))) return null
  const retryLabel = t('desktop.update.retry')
  const copy = state === undefined ? { label: retryLabel, detail: retryLabel } : updateCopy(state, t)
  const label = failed ? retryLabel : copy.label
  return <UiTooltip>
    <TooltipTrigger asChild>
      <span role="img" aria-label={label} className="inline-block size-2 rounded-full bg-blue-500 dark:bg-blue-400" />
    </TooltipTrigger>
    <TooltipContent side="right" portal={false}>{failed ? label : copy.detail}</TooltipContent>
  </UiTooltip>
}
