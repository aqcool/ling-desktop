/** Desktop welcome presentation; account and credential operations stay in the preload. */
import { Button as UiButton } from '@deepseek-ai/dsh-client-ui-components/src/client/components/ui/button.tsx'
import { Input as UiInput } from '@deepseek-ai/dsh-client-ui-components/src/client/components/ui/input.tsx'
import { Label as UiLabel } from '@deepseek-ai/dsh-client-ui-components/src/client/components/ui/label.tsx'
import { spinMotion } from '@deepseek-ai/dsh-client-ui-components/src/client/loopMotion.ts'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { SyntheticEvent } from 'react'
import { Toast } from '@deepseek-ai/dsh-client-ui-components/src/client/Toast.tsx'
import type { AccountView } from '@deepseek-ai/dsh-deepseek-account/types'
import type { WelcomeApi } from '../welcome-api.ts'

const actions = 'relative col-start-1 row-start-3 flex w-60 flex-col gap-4 self-stretch'

type Page = 'entry' | 'key' | 'account'

/**
 * Render the standalone welcome flow using shell-owned operations and localized copy.
 * Clearing the account attempt returns the sign-in status page to the initial choices.
 * @param props.api - isolated preload API; no account credentials reach the renderer.
 * @returns welcome pages with fixed bottom actions.
 */
export function Welcome({ api }: { api: WelcomeApi }) {
  const { messages: m } = api
  const [expiryNotice, setExpiryNotice] = useState(false)
  const [page, setPage] = useState<Page>('entry')
  const pageRef = useRef<Page>('entry')
  const visiblePage = useRef<Page>('entry')
  const [attempt, setAttempt] = useState<AccountView['attempt']>(null)
  const attemptRef = useRef<AccountView['attempt']>(null)
  const [starting, setStarting] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [copyFeedback, setCopyFeedback] = useState<{ status: 'idle' | 'busy' | 'copied' | 'failed' }>({ status: 'idle' })
  const copyState = copyFeedback.status
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const mounted = useRef(true)
  const revision = useRef(0)
  const input = useRef<HTMLInputElement>(null)
  const keyButton = useRef<HTMLButtonElement>(null)
  const focusEntry = useRef(false)

  function navigate(next: Page) {
    pageRef.current = next
    setPage(next)
  }
  function showAccount(state: AccountView) {
    if (pageRef.current === 'key' || (state.attempt === null && pageRef.current === 'entry')) return
    attemptRef.current = state.attempt
    setAttempt(state.attempt)
    setStarting(false)
    setCopyFeedback({ status: 'idle' })
    navigate(state.attempt === null || state.attempt.phase === 'cancelled' ? 'entry' : 'account')
  }

  useEffect(() => {
    mounted.current = true
    document.documentElement.lang = api.id
    document.title = m.welcomeTitle
    const takeNotice = (): void => {
      void api.takeNotice().then((notice) => {
        if (mounted.current && notice === 'session-expired') setExpiryNotice(true)
      }).catch((_closedChannel: unknown) => {
        // A closed Welcome IPC channel must not interrupt the sign-in page.
      })
    }
    takeNotice()
    const stop = api.onAccountState((state) => {
      revision.current++
      takeNotice()
      showAccount(state)
    })
    return () => { mounted.current = false; stop() }
  }, [api, m.welcomeTitle])

  useEffect(() => {
    if (page === 'entry' && visiblePage.current !== 'entry') void api.analytics?.('auth_page_view', {})
    visiblePage.current = page
    if (page === 'key') input.current?.focus()
    else if (page === 'entry' && focusEntry.current) {
      focusEntry.current = false
      keyButton.current?.focus()
    }
  }, [page, api])

  useEffect(() => {
    if (copyState !== 'copied' && copyState !== 'failed') return
    const timer = setTimeout(() => { setCopyFeedback({ status: 'idle' }) }, 2000)
    return () => { clearTimeout(timer) }
  }, [copyFeedback])

  async function saveKey(event: SyntheticEvent) {
    event.preventDefault()
    if (busyRef.current) return
    void api.analytics?.('api_key_save_click', {})
    const value = draft.trim()
    if (!/^[\x21-\x7e]+$/.test(value) || /^[A-Z][A-Z0-9_]*=[^=]/.test(value)
      || ((value.startsWith('"') || value.startsWith("'") || value.charCodeAt(0) === 96) && value.at(-1) === value[0])) {
      setError(value === '' ? m.welcomeKeyBlank : m.welcomeKeyInvalid)
      input.current?.focus()
      return
    }
    busyRef.current = true
    setBusy(true)
    setError('')
    try {
      const result = await api.saveApiKey(value)
      if (!mounted.current) return
      if (result.ok) setDraft('')
      else setError(m.welcomeKeyFailed)
    } catch {
      if (mounted.current) setError(m.welcomeKeyFailed)
    } finally {
      busyRef.current = false
      if (mounted.current) setBusy(false)
    }
  }
  async function skip() {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    try {
      await api.skip()
      if (mounted.current) setDraft('')
    } catch {
      if (mounted.current) setError(m.welcomeContinueFailed)
    } finally {
      busyRef.current = false
      if (mounted.current) setBusy(false)
    }
  }
  async function start() {
    navigate('account')
    setStarting(true)
    setAttempt(null)
    attemptRef.current = null
    const current = ++revision.current
    try {
      const state = await api.startSignIn()
      if (mounted.current && revision.current === current) showAccount(state)
    } catch {
      if (mounted.current && revision.current === current) setStarting(false)
    }
  }
  async function cancel() {
    if (cancelling || attemptRef.current === null) return
    setCancelling(true)
    const current = ++revision.current
    let state: AccountView | undefined
    try {
      state = await api.cancelSignIn(attemptRef.current.id)
    } catch (_cancelFailed) {
      // The current attempt remains visible so cancellation can be retried.
    } finally {
      if (mounted.current) setCancelling(false)
    }
    if (state !== undefined && mounted.current && revision.current === current) showAccount(state)
  }
  async function copyLink() {
    const current = attemptRef.current
    if (current?.phase !== 'waiting-browser' || (copyState === 'busy' || copyState === 'copied')) return
    setCopyFeedback({ status: 'busy' })
    try {
      await api.copySignInLink(current.id)
      if (mounted.current && attemptRef.current === current) setCopyFeedback({ status: 'copied' })
    } catch {
      if (mounted.current && attemptRef.current === current) setCopyFeedback({ status: 'failed' })
    }
  }

  const phase = starting ? 'initializing' : attempt?.phase ?? 'failed'
  const waiting = phase === 'waiting-browser'
  const failed = phase === 'expired' || phase === 'failed'
  const title = phase === 'initializing' ? m.welcomeAuthStarting
    : waiting ? m.welcomeAuthWaiting : phase === 'expired' ? m.welcomeAuthExpired
      : phase === 'failed' ? m.welcomeAuthFailed : m.welcomeAuthExchanging
  const heading = page === 'entry' ? 'welcome-heading' : page === 'key' ? 'key-title' : 'auth-status'
  const dismissExpiry = useCallback((): void => { setExpiryNotice(false) }, [])

  const inputHandlers = { onChange: (event) => { setDraft(event.target.value); setError('') } } satisfies React.ComponentProps<typeof UiInput>
  const copyLinkHandlers = { onClick: () => { void copyLink() } } satisfies React.ComponentProps<typeof UiButton>
  const signInHandlers = { onClick: () => { void api.analytics?.('auth_page_click', { button_name: 'sign_in' }); void start() } } satisfies React.ComponentProps<typeof UiButton>
  const enterKeyHandlers = { onClick: () => { void api.analytics?.('auth_page_click', { button_name: 'api-key' }); navigate('key') } } satisfies React.ComponentProps<typeof UiButton>
  const cancelHandlers = { onClick: () => { void cancel() } } satisfies React.ComponentProps<typeof UiButton>
  const skipHandlers = { onClick: () => { void skip() } } satisfies React.ComponentProps<typeof UiButton>
  const returnToEntryHandlers = {
    onClick: () => {
      if (busyRef.current) return
      setDraft(''); setError(''); focusEntry.current = true; navigate('entry')
    },
  } satisfies React.ComponentProps<typeof UiButton>
  return <>
    {expiryNotice && <Toast text={m.welcomeSessionExpired} onDone={dismissExpiry} />}
    <div className="shrink-0 basis-9 [app-region:drag]" aria-hidden="true" />
    <main className="grid min-h-0 flex-1 grid-rows-[40px_minmax(0,1fr)_104px] place-items-center px-12 pt-6 pb-[76px]" aria-labelledby={heading}>
      <img className="h-10 w-full [-webkit-user-drag:none]" src="assets/welcome-brand.svg" alt={m.welcomeBrand} width="472" height="40" />
      <div id="tagline" className="col-start-1 row-start-2 text-center text-2xl/10 whitespace-nowrap text-muted-foreground" hidden={page !== 'entry'}>
        <h1 id="welcome-heading"><span>{m.welcomeTaglineBefore}</span><em className="text-3xl font-medium text-foreground not-italic [&:lang(en)]:text-2xl">{m.welcomeTaglineBrand}</em><span>{m.welcomeTaglineAfter}</span></h1>
        <p id="welcome-description">{m.welcomeDescription}</p>
      </div>
      <form id="key-form" className="col-start-1 row-start-2 flex w-[440px] max-w-full flex-col items-center gap-10" hidden={page !== 'key'} noValidate onSubmit={(event) => { void saveKey(event) }} aria-busy={busy}>
        <header className="flex flex-col items-center gap-2 text-center"><h1 className="text-xl/8 font-normal tracking-[0.01em]" id="key-title">{m.welcomeKeyTitle}</h1><p className="text-base/5.5 tracking-[0.02em] text-muted-foreground" id="key-description">{m.welcomeKeyDescription}</p></header>
        <div className="relative w-full">
          <UiLabel className="sr-only" htmlFor="key-input">{m.welcomeKeyPlaceholder}</UiLabel>
          <UiInput ref={input} id="key-input" type="password" autoComplete="new-password" autoCapitalize="off" spellCheck={false} required
            aria-describedby="key-description key-error" aria-invalid={error !== ''} placeholder={m.welcomeKeyPlaceholder}
            value={draft} disabled={busy} {...inputHandlers} />
          <p id="key-error" className="absolute top-full mt-2 w-full text-sm/5.5" role="alert" hidden={error === ''}>{error}</p>
        </div>
      </form>
      <section id="auth-page" className={`col-start-1 row-start-2 flex flex-col items-center gap-3 text-center ${waiting || phase === 'expired' ? 'pt-7' : ''}`}
        hidden={page !== 'account'} aria-live="polite">
        <h1 id="auth-status" className="text-xl/6 font-normal">{title}</h1>
        <p id="auth-description" className="text-base/4 text-muted-foreground" hidden={!waiting && phase !== 'expired'}>{waiting ? m.welcomeAuthWaitingDescription : m.welcomeAuthExpiredDescription}</p>
        <UiButton variant="ghost" size="sm" id="auth-copy" type="button" hidden={!waiting} disabled={!waiting || (copyState === 'busy' || copyState === 'copied')} {...copyLinkHandlers} className="mt-5 w-60 [app-region:no-drag]">
          {copyState === 'copied' ? m.welcomeAuthCopied : copyState === 'failed' ? m.welcomeAuthCopyFailed : m.welcomeAuthCopyLink}
        </UiButton>
      </section>
      <div id="auth-actions" className={actions} hidden={page !== 'account'}>
        <UiButton id="auth-loading" type="button" hidden={failed} disabled aria-label={m.welcomeAuthExchanging} className="w-60 [app-region:no-drag]">
          <span aria-hidden ref={spinMotion} className="size-4 rounded-full border-2 border-current border-r-transparent" />
        </UiButton>
        <UiButton id="auth-retry" type="button" hidden={!failed} {...signInHandlers} className="w-60 [app-region:no-drag]">{m.welcomeAuthRetry}</UiButton>
        <UiButton variant="outline" id="auth-api-key" type="button" hidden={!failed} {...enterKeyHandlers} className="w-60 [app-region:no-drag]">{m.welcomeApiKey}</UiButton>
        <UiButton variant="outline" id="auth-cancel" type="button" hidden={failed}
          disabled={cancelling || phase === 'committing' || phase === 'succeeded' || (phase === 'initializing' && !attempt?.id)}
          {...cancelHandlers} className="w-60 [app-region:no-drag]">{m.welcomeAuthCancel}</UiButton>
      </div>
      <div id="entry-actions" className={actions} hidden={page !== 'entry'}>
        <UiButton id="sign-in" type="button" {...signInHandlers} className="w-60 [app-region:no-drag]">{m.welcomeSignIn}</UiButton>
        <UiButton variant="outline" ref={keyButton} id="api-key" type="button" {...enterKeyHandlers} className="w-60 [app-region:no-drag]">{m.welcomeApiKey}</UiButton>
      </div>
      <div id="key-actions" className={actions} hidden={page !== 'key'}>
        <UiButton id="save-key" type="submit" form="key-form" disabled={busy || draft.trim() === ''} className="w-60 [app-region:no-drag]">{m.welcomeKeySave}</UiButton>
        <UiButton variant="outline" id="skip-key" type="button" disabled={busy} {...skipHandlers} className="w-60 [app-region:no-drag]">{m.welcomeKeyLater}</UiButton>
        <UiButton variant="ghost" size="sm" id="back-to-login" type="button" disabled={busy} {...returnToEntryHandlers} className="absolute top-[calc(100%+16px)] [app-region:no-drag]">{m.welcomeKeyBack}</UiButton>
      </div>
    </main>
  </>
}
