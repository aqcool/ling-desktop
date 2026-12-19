/** Account authorization dialog; errors allow retry after cancelling any active attempt. */
import { useCallback, useEffect, useState } from 'react'
import { DialogContent, Dialog, DialogTitle, UiButton, IconCloseOutlineRegular, IconLoadingOutlineRegular, spinMotion } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { AccountSnapshot } from './AccountSection.tsx'
import type { SignInAttemptId } from '@deepseek-ai/dsh-deepseek-account/types'
import type { AccountKey } from './locales.ts'
import { authorizeUrlWithTheme } from './authorize-url.ts'

/** @param props - safe account state, localized copy, and user actions. @returns login dialog. */
export function SignInDialog({ account, colorScheme, start, cancel, close, useApiKey, t }: {
  account: AccountSnapshot
  /** Resolved scheme of the active application theme; the copied link carries it. */
  colorScheme: 'light' | 'dark'
  start: () => Promise<void>
  cancel: (id: SignInAttemptId) => Promise<void>
  close: () => void
  useApiKey: () => void
  t: (key: AccountKey) => string
}) {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [copyResult, setCopyResult] = useState<{ messageKey: 'copiedLink' | 'copyFailed' } | null>(null)
  const attempt = account.view?.attempt
  useEffect(() => { setCopyResult(null) }, [attempt?.id, attempt?.authorizeUrl])
  useEffect(() => {
    if (copyResult === null) return
    const timer = setTimeout(() => { setCopyResult(null) }, 2000)
    return () => { clearTimeout(timer) }
  }, [copyResult])
  const authorizeUrl = attempt?.authorizeUrl
  const phase = attempt?.phase
  const active = busy || phase === 'initializing' || phase === 'waiting-browser' || phase === 'exchanging' || phase === 'committing'
  const expired = phase === 'expired'
  const localFailure = failed || account.loginFailed || account.failed
  const error = localFailure || phase === 'failed'
  const failureKey = !localFailure
    && phase === 'failed' && attempt?.errorCode === 'no-response' ? 'noResponse' : 'failed'
  const waiting = active && !error
  const committing = phase === 'committing'
  useEffect(() => { if (account.view?.status === 'credential-stored') close() }, [account.view?.status, close])
  const run = useCallback(async (action: () => Promise<void>): Promise<void> => {
    setBusy(true)
    setFailed(false)
    try { await action() } catch { setFailed(true) } finally { setBusy(false) }
  }, [])
  const dismiss = useCallback((): void => {
    if (committing || busy) return
    if (active && attempt) void run(async () => { await cancel(attempt.id); close() })
    else close()
  }, [active, attempt, busy, cancel, close, committing, run])
  const retry = useCallback(async (): Promise<void> => {
    if (active && attempt) await cancel(attempt.id)
    await start()
  }, [active, attempt, cancel, start])
  const copyLink = async (authorizeUrl: string) => {
    try {
      await navigator.clipboard.writeText(authorizeUrlWithTheme(authorizeUrl, colorScheme))
      setCopyResult({ messageKey: 'copiedLink' })
    } catch { setCopyResult({ messageKey: 'copyFailed' }) }
  }
  const startSignIn = useCallback((): void => { void run(retry) }, [retry, run])
  const title = error ? t('failureTitle') : active ? t('browserTitle') : expired ? t('timeoutTitle') : t('loginTitle')
  const buttonHandlers = {
    onClick: authorizeUrl ? () => { void copyLink(authorizeUrl) } : undefined,
  } satisfies React.ComponentProps<typeof UiButton>
  return <Dialog open onOpenChange={dismiss}>
    <DialogContent aria-label={title} aria-describedby={undefined} showCloseButton={false} className="flex max-h-[calc(100dvh-48px)] flex-col overflow-hidden gap-0 p-0 max-w-sm">
      <DialogTitle asChild><span className="sr-only">{title}</span></DialogTitle>
      <div className="flex flex-col gap-2.5 p-5 pb-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="m-0 text-base font-semibold tracking-tight text-foreground">{title}</h2>
          <UiButton variant="ghost" size="icon-sm" type="button" className="inline-flex items-center justify-center" aria-label={t('close')} onClick={dismiss}>
            <IconCloseOutlineRegular size={14} />
          </UiButton>
        </div>
        {waiting ? <p className="m-0 text-sm leading-relaxed text-muted-foreground">
          {t('browserPrompt')}<UiButton variant="ghost" size="sm" type="button" className="mx-0.5 inline p-0 underline underline-offset-2 disabled:cursor-not-allowed disabled:opacity-50" disabled={!authorizeUrl}
            {...buttonHandlers}>
            {t(copyResult?.messageKey ?? 'copyLink')}
          </UiButton>{t('browserDescription')}
        </p> : <p className="m-0 text-sm leading-relaxed text-muted-foreground">
          {error ? t(failureKey) : expired ? t('timeoutDescription') : t('loginDescription')}
        </p>}
      </div>
      <div className="flex items-center justify-end gap-2 border-t border-border/60 px-5 py-3.5">
        <UiButton type="button" variant="outline"  disabled={committing || busy}
          onClick={active ? dismiss : useApiKey}>{t(active ? 'cancel' : 'addApiKey')}</UiButton>
        <UiButton type="button" className="min-w-20" disabled={busy || committing || waiting || account.view === undefined}
          aria-label={waiting ? t('waiting') : undefined} onClick={startSignIn}>
          {waiting ? <IconLoadingOutlineRegular ref={spinMotion} /> : t(expired || error ? 'retry' : 'signIn')}
        </UiButton>
      </div>

    </DialogContent>
  </Dialog>
}
