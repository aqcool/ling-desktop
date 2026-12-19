/** Account settings renders safe Host state and explicit login actions. */
import { Big } from 'big.js'
import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react'
import { UiButton, buttonVariants, IconRightUpOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { AccountDetails, AccountView, SignInAttemptId, SignInAttemptView } from '@deepseek-ai/dsh-deepseek-account/types'
import type { PropsRuntime, PropsLocale, InjectFace, HostObservable } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { PlatformPage, PlatformPages } from './platform-pages.ts'
import { formatBalance } from './formatBalance.ts'
import { SignOutDialog } from './SignOutDialog.tsx'
import { AccountAvatar } from './AccountAvatar.tsx'
import type { AccountAvatarSnapshot } from './account-avatar.ts'
import { authorizeUrlWithTheme } from './authorize-url.ts'

const LINK_BTN = buttonVariants({ variant: 'outline', size: 'sm', className: 'aria-disabled:pointer-events-none aria-disabled:opacity-50' })
const PRIMARY_LINK_BTN = buttonVariants({ size: 'sm', className: 'aria-disabled:pointer-events-none aria-disabled:opacity-50' })

/** Safe account snapshot shared by the settings page and launcher. */
export interface AccountSnapshot {
  /** Latest Host state, absent until the stream responds. */
  view: AccountView | undefined
  /** Sanitized profile and balance query outcomes, absent while loading. */
  details: Partial<AccountDetails> | undefined
  /** Shared picture load; absent until a profile supplies a picture or after sign-out. */
  avatar: AccountAvatarSnapshot | undefined
  /** Whether the state stream failed. */
  failed: boolean
  /** Explicitly opened account dialog outside onboarding. */
  loginVisible?: boolean
  /** Latest explicit start request failed before a Host state was available. */
  loginFailed?: boolean
  /** Model credential onboarding owns the login dialog and delays account notifications while mounted. */
  onboarding?: boolean
  /** Desktop introduction covers the workspace during loading, saving, and exit animation.
   * True on Desktop until shell.overlay reports visibility, false in browsers; Desktop layouts must render that slot.
   */
  desktopOnboardingVisible?: boolean
}

/** Host operations injected into the Cordis-free account component. */
export interface AccountSectionInjected {
  /** @param snapshot - picture attempt whose rendered image failed; superseded attempts are ignored. */
  avatarFailed: (snapshot: AccountAvatarSnapshot) => void
  /** Subscribe to live credential-expiry notifications.
   * @param listener - callback after the current credential is removed.
   * @returns listener cleanup.
   */
  subscribeSessionExpired?: (listener: () => void) => () => void
  /** Subscribe to live model sign-in guidance; the returned function removes the listener.
   * @param listener - callback for one rejected account-model request.
   * @returns listener cleanup.
   */
  subscribeModelSignInRequired?: (listener: () => void) => () => void
  /** Desktop-only: show one page in the account feature's shared native host; absent in ordinary browsers. */
  openPlatformPage?: PlatformPages['open']

  /** Account stream owned by the Host, observed through a framework hook. */
  hooks: {
    account: HostObservable<AccountSnapshot>
  }
  /**
   * Retry a failed avatar, read the profile and balances, and notify account refresh extensions. The Settings launcher
   * calls it on each entry, and a page opener on return from top-up.
   * @returns after the account queries settle; image loading completes independently.
   */
  refreshAccount: () => Promise<void>
  /** Open the external support questionnaire with the account, build and environment sampled by this click. */
  contactUs: () => void
  /** Open or dismiss the login dialog. */
  showLogin: (visible: boolean) => void
  /** Claim dialog ownership for the onboarding step. */
  setOnboarding: (active: boolean) => void
  /** @returns after the login attempt is created. */
  start: () => Promise<void>
  /** @param id - attempt to cancel. @returns after cancellation or an already-admitted commit. */
  cancel: (id: SignInAttemptId) => Promise<void>
  /** @returns whether a running task currently uses the account token. */
  hasRunningAccountTasks: () => Promise<boolean>
  /** @returns after local account credentials are removed. */
  signOut: () => Promise<void>
}
/** Composed account section props. */
export type AccountSectionProps =
  PropsRuntime<'settings.section'> & PropsLocale<'settings.account'> & InjectFace<AccountSectionInjected>
/** The running sign-in attempt's actions: the authorization link and its Cancel. */
function AttemptActions({ attempt, busy, colorScheme, t, run, cancel }: {
  readonly attempt: SignInAttemptView
  readonly busy: boolean
  readonly colorScheme: 'light' | 'dark'
  readonly t: AccountSectionProps['t']
  readonly run: (action: () => Promise<void>) => Promise<void>
  readonly cancel: AccountSectionInjected['cancel']
}) {
  const cancelAttempt = useCallback((): void => { void run(() => cancel(attempt.id)) }, [attempt.id, cancel, run])
  return <div className="flex items-center gap-2">
    {attempt.authorizeUrl && <a className={LINK_BTN} href={authorizeUrlWithTheme(attempt.authorizeUrl, colorScheme)}
      target="_blank" rel="noreferrer">
      {t('open')}
    </a>}
    <UiButton type="button" variant="outline" disabled={busy || attempt.phase === 'committing'} onClick={cancelAttempt}>{t('cancel')}</UiButton>
  </div>
}
/** @param props - localized actions, account subscription, and the shared Platform page channel. @returns account settings UI. */
export function AccountSection({
  t, useAccount, useTheme, start, cancel, signOut, hasRunningAccountTasks, openPlatformPage, avatarFailed,
}: AccountSectionProps) {
  const { view: state, details, avatar, failed: streamFailed } = useAccount(value => value)
  const colorScheme = useTheme(snapshot => snapshot.active.colorScheme)
  // The shared host owns the native view; this page holds only its own request,
  // and only while it is the latest owner.
  const releasePage = useRef<(() => void) | undefined>(undefined)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [signOutImpact, setSignOutImpact] = useState<boolean | 'unknown'>()
  const closeSignOut = useCallback((): void => { setSignOutImpact(undefined) }, [])
  const profile = details?.profile?.status === 'ready' ? details.profile.value : undefined
  const wallets = details?.balance?.status === 'ready' ? details.balance.value : undefined
  const bonusWallets = details?.balance?.status === 'ready'
    ? details.balance.bonusWallets.filter(wallet => new Big(wallet.balance).gt(0)) : []
  const showBonusRow = details?.balance?.status !== 'ready' || bonusWallets.length > 0
  const attempt = state?.attempt
  const active = attempt !== null && attempt !== undefined
    && ['initializing', 'waiting-browser', 'exchanging', 'committing'].includes(attempt.phase)
  const signedIn = state?.status === 'credential-stored'
  useEffect(() => () => { releasePage.current?.(); releasePage.current = undefined }, [])
  useEffect(() => {
    if (signedIn) return
    releasePage.current?.()
    releasePage.current = undefined
  }, [signedIn])
  const showPage = (open: PlatformPages['open'], page: PlatformPage) => {
    releasePage.current?.()
    releasePage.current = open(page, () => { releasePage.current = undefined })
  }
  const run = useCallback(async (action: () => Promise<void>): Promise<void> => {
    setBusy(true)
    setFailed(false)
    try { await action() } catch { setFailed(true) } finally { setBusy(false) }
  }, [])
  /**
   * @param event - click on a Platform destination link.
   * @returns nothing; on Desktop the embedded page replaces the pending navigation.
   */
  const openUsage = useCallback((event: MouseEvent<HTMLAnchorElement>): void => {
    if (openPlatformPage !== undefined && signedIn) { event.preventDefault(); showPage(openPlatformPage, 'usage') }
  }, [openPlatformPage, signedIn])
  const openSignIn = useCallback((): void => { void run(start) }, [run, start])
  const requestSignOut = useCallback((): void => {
    void run(async () => {
      try { setSignOutImpact(await hasRunningAccountTasks()) }
      catch { setSignOutImpact('unknown') }
    })
  }, [run, hasRunningAccountTasks])
  /**
   * The Platform entry the balance rows share with the Usage action: an embedded page on
   * Desktop, a new tab elsewhere. A wallet read that failed still reaches the same
   * destination, so the user can inspect the balance the Harness could not load; the
   * destination comes from the account links, not from the wallet response.
   * @param label - localized link copy.
   * @param className - link treatment for the row that renders it, absent when the sheet has no such rule.
   * @returns the Platform anchor.
   */
  const platformLink = (label: string, className: string | undefined) => (
    <a className={className} href={state?.links.usageUrl} aria-disabled={state === undefined}
      target="_blank" rel="noreferrer" onClick={openUsage}>{label}</a>
  )
  const status = failed || streamFailed || attempt?.phase === 'failed' ? t('failed')
    : attempt?.phase === 'expired' ? t('expired')
      : active ? t(attempt.phase === 'initializing' ? 'initializing' : attempt.phase === 'waiting-browser' ? 'waiting' : 'completing')
        : signedIn ? profile?.contact ?? t(details?.profile === undefined ? 'loading' : 'profileUnavailable') : t('signInDescription')
  if (!signedIn && !active) return (
    <section className="flex flex-col gap-4" aria-label={t('nav')}>
      <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-card p-5 shadow-sm">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-base font-semibold text-foreground">{t('settingsSignedOutTitle')}</span>
          <span className="text-sm leading-relaxed text-muted-foreground" role="status">
            {failed || streamFailed ? t('failed') : t('settingsSignedOutDescription')}
          </span>
        </div>
        <UiButton type="button" className="shrink-0 px-5" disabled={busy || state === undefined}
          onClick={openSignIn}>{t('signIn')}</UiButton>
      </div>
    </section>
  )
  return (
    <section className="flex flex-col gap-4" aria-label={t('nav')}>
      <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-card p-4 shadow-sm">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-muted-foreground" data-avatar-status={signedIn ? avatar?.status : undefined}>
            <AccountAvatar avatar={signedIn ? avatar : undefined} avatarFailed={avatarFailed} />
          </span>
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-semibold text-foreground">{signedIn ? profile?.name ?? t('signedIn') : t('signedOut')}</span>
            <span className="truncate text-sm text-muted-foreground" role="status">{status}</span>
          </div>
        </div>
        {signedIn && <a className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-sm text-muted-foreground no-underline transition-colors hover:bg-accent hover:text-foreground" href={new URL('/', state.links.usageUrl).href} target="_blank" rel="noopener noreferrer">
          {t('accountInfo')}<IconRightUpOutlineRegular size={12} />
        </a>}
      </div>
      {active && <AttemptActions attempt={attempt} busy={busy} colorScheme={colorScheme} t={t} run={run} cancel={cancel} />}
      <div className="flex flex-col divide-y divide-border rounded-xl border border-border bg-card px-4 shadow-sm">
        <div className="flex items-center justify-between gap-4 py-3.5 text-sm">
          <span className="text-foreground">{t('balance')}</span>
          {signedIn && wallets !== undefined && wallets.length > 0
            ? <span className="inline-flex items-center gap-2 font-medium tabular-nums text-foreground">{wallets.map(wallet => <span key={wallet.currency}>
              {formatBalance(wallet.balance, wallet.currency === 'CNY' ? '¥' : '$')}
            </span>)}</span>
            : !signedIn || details?.balance === undefined
              ? <span className="text-sm text-muted-foreground">{t(!signedIn ? 'balanceSignedOut' : 'loading')}</span>
              : platformLink(t('balanceUnavailable'), 'text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground')}
        </div>
        {signedIn && showBonusRow && (
          <div className="flex items-center justify-between gap-4 py-3.5 text-sm">
            <span className="text-foreground">{t('bonusBalance')}</span>
            <span className="inline-flex items-center">
              {bonusWallets.length > 0
                ? <span className="inline-flex items-center gap-2 font-medium tabular-nums text-foreground">{bonusWallets.map(wallet => <span key={wallet.currency}>
                  {formatBalance(wallet.balance, wallet.currency === 'CNY' ? '¥' : '$')}
                </span>)}</span>
                : details?.balance === undefined
                  ? <span className="text-sm text-muted-foreground">{t('loading')}</span>
                  : platformLink(t('balanceUnavailable'), 'text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground')}
            </span>
          </div>
        )}
        <div className="flex items-center justify-between gap-4 py-3.5 text-sm">
          <span className="text-muted-foreground">{t('more')}</span>
          <div className="flex items-center gap-2">
            {platformLink(t('usage'), LINK_BTN)}
            <a className={PRIMARY_LINK_BTN} href={state?.links.topUpUrl} aria-disabled={state === undefined}
              target="_blank" rel="noreferrer"
              onClick={(event) => { if (openPlatformPage !== undefined && signedIn) { event.preventDefault(); showPage(openPlatformPage, 'top-up') } }}>{t('topUp')}</a>
          </div>
        </div>
      </div>
      {signedIn && <div className="flex items-center justify-end pt-1">
        <UiButton type="button" variant="outline"  disabled={busy} onClick={requestSignOut}>{t('signOut')}</UiButton>
      </div>}
      {signedIn && signOutImpact !== undefined && <SignOutDialog running={signOutImpact} signOut={signOut}
        close={closeSignOut} t={t} />}
    </section>
  )
}
