/** Access address, QR login, and pairing approvals for browser sign-in. */
import { QRCodeSVG } from 'qrcode.react'
import { UiButton, IconWarningOutlineMedium, StateDot } from '@deepseek-ai/dsh-client-ui-components/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { RemoteConnectionContentProps } from './slots.ts'
import { PairingRequests } from './PairingRequests.tsx'

const CAUTION_CLASS = 'flex items-start gap-2 p-3 border border-solid border-[color-mix(in_srgb,var(--color-amber-500)_40%,transparent)] rounded-lg bg-[color-mix(in_oklab,_var(--color-amber-500)_10%,_transparent)]'
const CAUTION_ICON_CLASS = 'inline-flex flex-none mt-0.5 text-amber-500'
const WARNING_TEXT_CLASS = 'm-0 text-sm leading-5 [overflow-wrap:anywhere]'
const ERROR_CLASS = 'm-0 text-sm leading-5 [overflow-wrap:anywhere] py-2.5 px-3 rounded-md bg-[color-mix(in_srgb,var(--destructive)_10%,transparent)]'
const ACTIONS_CLASS = 'flex items-center flex-wrap gap-2 [&>button]:flex-none [&>button]:whitespace-nowrap @max-[480px]:flex-col @max-[480px]:items-stretch @max-[480px]:[&>button]:w-full'

/** Renderer-derived section data, localized copy, and actions. */
export type RemoteConnectionSectionProps = RemoteConnectionContentProps & PropsLocale<'remoteConnection'>

/**
 * Present address prerequisites, an access address, available QR login, and pairing cards.
 * @param props - Section injection and standard slot props.
 * @returns Remote connection settings content.
 */
export function RemoteConnectionSection(props: RemoteConnectionSectionProps) {
  const { t, useRemoteConnection, useApproval } = props
  const pairingAvailable = useApproval(state => state.available)
  const available = useRemoteConnection(state => state.deployment?.availability === 'available')
  const loading = useRemoteConnection(state => state.phase === 'loading' && state.deployment === null)
  if (loading) return <section className="@container flex flex-col w-full min-w-0 text-foreground gap-3 [&>p+section]:mt-3" aria-label={t('title')}>
    <AccessAddressCard {...props} />
    {pairingAvailable && <PairingRequests {...props} />}
    <div className="flex items-center justify-center min-h-[160px]" role="status" aria-label={t('loading')}><StateDot state="ongoing" size={20} /></div>
  </section>
  return <section className="@container flex flex-col w-full min-w-0 text-foreground gap-3 [&>p+section]:mt-3" aria-label={t('title')}>
    <h2 className="m-0 text-2xl font-normal leading-8 text-foreground">{t('title')}</h2>
    <ConnectionNotice {...props} />
    <AccessAddressCard {...props} />
    {available && <QrLoginCard {...props} />}
    {pairingAvailable && <PairingRequests {...props} />}
  </section>
}

function ConnectionNotice({ t, useRemoteConnection }: Pick<RemoteConnectionSectionProps, 't' | 'useRemoteConnection'>) {
  const deployment = useRemoteConnection(state => state.deployment)
  if (deployment === null) return null
  if (deployment.availability === 'available') return <p className="m-0 text-sm leading-5.5 text-muted-foreground">{t('addressDescription')}</p>
  const [message, ...steps] = t(deployment.availability).split('\n')
  return <div className={CAUTION_CLASS} role="status">
    <span className={CAUTION_ICON_CLASS} aria-hidden="true"><IconWarningOutlineMedium /></span>
    <div className="flex flex-col gap-1 min-w-0">
      <p className={WARNING_TEXT_CLASS}>{message}</p>
      {steps.length > 0 && <ol className={`${WARNING_TEXT_CLASS} ps-[1.5em] list-decimal`}>
        {steps.map(step => <li key={step}>{step}</li>)}
      </ol>}
    </div>
  </div>
}

function QrLoginCard({ t, useRemoteConnection, create, cancel, reload }: Pick<RemoteConnectionSectionProps,
  't' | 'useRemoteConnection' | 'create' | 'cancel' | 'reload'>) {
  const { deployment, phase, ticket, error, remainingSeconds, retainDetails } = useRemoteConnection(state => state)
  const busy = phase === 'loading' || phase === 'creating' || phase === 'cancelling'
  const http = deployment?.url.startsWith('http:') === true
  const visibleTicket = phase === 'pending' && ticket !== null ? ticket : null
  const showQrPreview = visibleTicket !== null || busy
  const showDetails = visibleTicket !== null || retainDetails
  const regenerate = ticket !== null || retainDetails || phase === 'used' || phase === 'expired' || phase === 'replaced'
  const showQrBody = phase !== 'ready' && phase !== 'cancelled'
  return <section className="flex flex-col gap-4 box-border py-4 min-w-0 border-0 border-t border-solid border-t-border" aria-label={t('qrTitle')} aria-busy={busy || undefined}>
    <header className="flex items-center justify-between flex-wrap gap-3 min-w-0 @max-[480px]:flex-col @max-[480px]:items-stretch @max-[480px]:gap-2">
      <h3 className="m-0 text-sm leading-5.5 font-medium">{t('qrTitle')}</h3>
      <div className="flex justify-end flex-wrap gap-2 max-w-full ms-auto [&>button]:flex-none [&>button]:whitespace-nowrap @max-[480px]:flex-col @max-[480px]:items-stretch @max-[480px]:w-full @max-[480px]:ms-0 @max-[480px]:[&>button]:w-full">
        <UiButton type="button" size="sm" disabled={busy} onClick={create}>
          {t(regenerate ? 'regenerate' : 'generate')}
        </UiButton>
        {(ticket !== null || phase === 'creating') && <UiButton type="button" variant="outline" size="sm" disabled={busy} onClick={cancel}>{t('cancel')}</UiButton>}
      </div>
    </header>
    {showQrBody && <div className="flex flex-col gap-3 min-w-0">
      {showQrPreview && <div className="flex items-center justify-center w-[240px] max-w-full aspect-square mx-auto">
        {visibleTicket !== null && <QRCodeSVG className="block w-full h-auto aspect-square rounded-md" value={visibleTicket.url} size={240} marginSize={4} level="M" role="img" aria-label={t('qr')} title={t('qr')} />}
        {busy && <div className="flex items-center justify-center min-h-8" role="status" aria-label={t(phase)}><StateDot state="ongoing" size={20} /></div>}
      </div>}
      <div className="flex flex-col min-w-0 gap-3">
        {showQrPreview && <div className={showDetails ? 'flex flex-col min-w-0 gap-3' : 'flex flex-col min-w-0 gap-3 invisible'} aria-hidden={!showDetails || undefined}>
          <p className="m-0 text-sm leading-5 [overflow-wrap:anywhere] text-muted-foreground flex justify-center w-full mb-4">
            <span className="flex-none tabular-nums whitespace-nowrap" role="timer" aria-live="off">{t('expires', { seconds: String(remainingSeconds) })}</span>
          </p>
          <CredentialWarning t={t} http={http} method="qr" />
        </div>}
        {phase === 'expired' && <div className={CAUTION_CLASS} role="status">
          <span className={CAUTION_ICON_CLASS} aria-hidden="true"><IconWarningOutlineMedium /></span>
          <div className="flex flex-col gap-1 min-w-0"><p className={WARNING_TEXT_CLASS}>{t('expired')}</p></div>
        </div>}
        {(phase === 'used' || phase === 'replaced')
        && <p className={WARNING_TEXT_CLASS} role="status">{t(phase)}</p>}
        {error !== null && <p className={ERROR_CLASS} role="alert">{t(error)}</p>}
        {(error === 'loadFailed' || error === 'statusFailed') && <div className={ACTIONS_CLASS}>
          <UiButton type="button" variant="outline" size="sm" onClick={reload}>{t('retry')}</UiButton>
        </div>}
      </div>
    </div>}
  </section>
}

function AccessAddressCard({ t, useRemoteConnection, useLoginLink, copyLink, reload }: Pick<RemoteConnectionSectionProps,
  't' | 'useRemoteConnection' | 'useLoginLink' | 'copyLink' | 'reload'>) {
  const deployment = useRemoteConnection(state => state.deployment)
  const error = useRemoteConnection(state => state.error)
  const link = useLoginLink(state => state)
  const confirmed = deployment !== null && link.phase !== 'unverified' && link.phase !== 'loading'
  const credentialUrl = confirmed && deployment.loginUrlAllowed ? link.url : null
  const http = deployment?.url.startsWith('http:') === true
  return <section className="flex flex-col gap-4 box-border py-4 min-w-0 border-0 border-t border-solid border-t-border" aria-label={t('addressTitle')}>
    <header className="flex flex-col gap-1.5">
      <h3 className="m-0 text-sm leading-5.5 font-medium">{t('addressTitle')}</h3>
    </header>
    {deployment?.availability !== 'available' && error !== null && <>
      <p className={ERROR_CLASS} role="alert">{t(error)}</p>
      <div className={ACTIONS_CLASS}><UiButton type="button" variant="outline" size="sm" onClick={reload}>{t('retry')}</UiButton></div>
    </>}
    <div className="flex items-center gap-3 min-w-0 [&>button]:flex-none [&>button]:whitespace-nowrap @max-[480px]:items-stretch @max-[480px]:flex-col @max-[480px]:gap-2">
      <div className="flex h-8 min-w-0 flex-1 items-center overflow-hidden rounded-md border border-border px-2.5 @max-[480px]:flex-auto">
        <code className="block w-full min-w-0 overflow-hidden whitespace-nowrap text-sm leading-5 [mask-image:linear-gradient(to_right,var(--foreground)_55%,transparent_98%)]">{confirmed ? credentialUrl ?? deployment.url : link.pageOrigin}</code>
      </div>
      <UiButton type="button" variant="outline" size="sm" disabled={!confirmed || link.phase === 'copying'} onClick={copyLink}>
        {t('copyLink')}
      </UiButton>
    </div>
    {credentialUrl !== null && link.copied && <CredentialWarning t={t} http={http} method="link" />}
  </section>
}

function CredentialWarning({ t, http, method }: PropsLocale<'remoteConnection'> & { http: boolean; method: 'qr' | 'link' }) {
  return <div className={CAUTION_CLASS}>
    <span className={CAUTION_ICON_CLASS} aria-hidden="true"><IconWarningOutlineMedium /></span>
    <div className="flex flex-col gap-1 min-w-0">
      <p className="m-0 text-sm leading-5 font-medium">{t(method === 'qr' ? 'warningTitle' : 'linkWarningTitle')}</p>
      <p className={WARNING_TEXT_CLASS}>{t(method === 'qr' ? 'warning' : 'linkWarning')}</p>
      {http && <p className={WARNING_TEXT_CLASS}>{t('httpWarning')}</p>}
    </div>
  </div>
}
