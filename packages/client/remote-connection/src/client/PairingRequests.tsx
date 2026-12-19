/** Approval controls and persistent outcome notices, independent of Cordis contexts. */
import { useCallback, useId, useState } from 'react'
import { UiButton, IconWarningOutlineMedium, StateDot, Toast } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-resources/client'
import type { RemoteConnectionContentProps } from './slots.ts'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type { PairingDecision, PairingRequestId, PendingPairingRequest } from '../types.ts'
import type { ApprovalState } from './pairing-approval.ts'
import type {} from './pairing-resource.ts'

/** Owner operations and mutation state bound by the client plugin. */
export interface PairingInjected {
  readonly hooks: { readonly approval: ObservableSnapshot<ApprovalState> }
  /** @param id - selected request. @param decision - allow or deny. @returns after the operation settles. */
  decide: (id: PairingRequestId, decision: PairingDecision) => Promise<void>
  /** Dismiss the latest approval outcome. */
  dismiss: () => void
}

type Face = InjectFace<PairingInjected> & PropsLocale<'remoteConnection'>

/**
 * Render one pending request with its allow and deny decisions bound to that request.
 * @param props - the request, the decision state, the owner action, and localized copy.
 * @returns the request row.
 */
function PairingRequestRow({ request, busy, decide, t }: {
  readonly request: PendingPairingRequest
  readonly busy: boolean
  readonly decide: PairingInjected['decide']
  readonly t: Face['t']
}) {
  const allow = useCallback((): void => { void decide(request.id, 'allow') }, [decide, request.id])
  const deny = useCallback((): void => { void decide(request.id, 'deny') }, [decide, request.id])
  return <div className="flex items-center gap-3 min-w-0 p-3 border border-solid border-border rounded-md @max-[480px]:flex-col @max-[480px]:items-stretch">
    <div className="flex flex-1 flex-col gap-2 min-w-0">
      <div className="flex items-center flex-wrap gap-2 min-w-0">
        <span className="text-muted-foreground">{t('pairing.code')}</span>
        <code className="font-[family-name:var(--font-mono)] text-base leading-6 tracking-[2px] tabular-nums">{request.code.slice(0, 4)} {request.code.slice(4)}</code>
      </div>
      <p className="m-0 text-muted-foreground flex flex-wrap gap-y-1 gap-x-2 [overflow-wrap:anywhere]">
        <span>{t('pairing.sourceIp')}</span>
        <span>{request.sourceIp ?? t('pairing.sourceIpUnknown')}</span>
      </p>
    </div>
    <div className="flex justify-end flex-wrap gap-2 max-w-full ms-auto flex-none [&>button]:flex-none [&>button]:whitespace-nowrap @max-[480px]:flex-col @max-[480px]:items-stretch @max-[480px]:w-full @max-[480px]:ms-0 @max-[480px]:[&>button]:w-full">
      <UiButton type="button" size="sm" disabled={busy} onClick={allow}>{t('pairing.approve')}</UiButton>
      <UiButton type="button" variant="outline" size="sm" disabled={busy} onClick={deny}>{t('pairing.deny')}</UiButton>
    </div>
  </div>
}

/**
 * Render pending request codes and connection source IP addresses within Remote connection settings.
 * @param props - standard resource hook, owner actions, mutation state and localized copy.
 * @returns the approval card with live requests or feedback about the list read.
 */
export function PairingRequests({ useResource, useApproval, decide, t }: Pick<RemoteConnectionContentProps, 'useResource'> & Face) {
  const title = useId()
  const [retry, setRetry] = useState(0)
  const requests = useResource<'device-pairing'>(`dsh-resource://device-pairing/requests?retry=${String(retry)}`)
  const busy = useApproval(value => value.busy)
  const retryRequests = useCallback(() => { setRetry(value => value + 1) }, [])
  const pendingRequests = requests.status === 'live' ? requests.value?.requests : undefined
  const hasRequests = pendingRequests !== undefined && pendingRequests.length > 0
  return <section className="flex flex-col gap-4 box-border py-4 min-w-0 border-0 border-t border-solid border-t-border text-sm leading-5" aria-labelledby={title}>
    <header className="flex items-center justify-between flex-wrap gap-3 min-w-0 @max-[480px]:flex-col @max-[480px]:items-stretch @max-[480px]:gap-2">
      <h3 className="m-0 text-sm leading-5.5 font-medium" id={title}>{t('pairing.title')}</h3>
    </header>
    <p className="m-0 text-sm leading-5 [overflow-wrap:anywhere] text-muted-foreground">{t('pairing.description')}</p>
    {hasRequests && <div className="flex items-start gap-2 p-3 border border-solid border-[color-mix(in_srgb,var(--color-amber-500)_40%,transparent)] rounded-lg bg-[color-mix(in_oklab,_var(--color-amber-500)_10%,_transparent)]" role="note">
      <span className="inline-flex flex-none mt-0.5 text-amber-500" aria-hidden="true"><IconWarningOutlineMedium /></span>
      <p className="m-0 text-sm leading-5 [overflow-wrap:anywhere]">{t('pairing.permission')}</p>
    </div>}
    {requests.status === 'loading' && <div className="flex justify-center p-4" role="status" aria-label={t('pairing.loading')}><StateDot state="ongoing" /></div>}
    {(requests.status === 'failed' || requests.status === 'none') && <div className="flex flex-wrap items-center gap-2">
      <p className="m-0 text-destructive" role="alert">{t('pairing.readFailed')}</p>
      <UiButton type="button" variant="outline" size="sm" onClick={retryRequests}>{t('pairing.retry')}</UiButton>
    </div>}
    {pendingRequests?.map(request => (
      <PairingRequestRow key={request.id} request={request} busy={busy} decide={decide} t={t} />
    ))}
  </section>
}

/**
 * Announce the decision even when the owner has closed Settings.
 * @param props - mutation state, notice dismissal and localized copy.
 * @returns the current toast, or nothing.
 */
export function PairingToast({ useApproval, dismiss, t }: PropsRuntime<'shell.overlay'> & Face) {
  const state = useApproval(value => value)
  if (state.notice === null) return null
  return <Toast key={state.sequence} text={t(`pairing.${state.notice}`)} onDone={dismiss}
    {...state.notice === 'approved' || state.notice === 'denied' ? { tone: 'success' as const } : {}} />
}
