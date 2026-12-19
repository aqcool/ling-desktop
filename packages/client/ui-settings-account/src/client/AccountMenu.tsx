/** Settings launcher and account notices that outlive the settings panel. */
import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react'
import { TooltipContent, TooltipTrigger, UiTooltip, UiButton, Toast, IconSettingsOutlineRegular } from '@deepseek-ai/dsh-client-ui-components/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { AccountSectionInjected } from './AccountSection.tsx'
import { SignInDialog } from './SignInDialog.tsx'
import type {} from './account-ui.ts'

/** Account launcher composed by the settings shell. */
export type AccountMenuProps = PropsRuntime<'settings.launcher'> & PropsLocale<'settings.account'> & InjectFace<AccountSectionInjected>

/** Open settings directly, regardless of account state.
 * @param props - sidebar geometry, settings navigation and account operations.
 * @returns settings launcher.
 */
export function AccountMenu({
  subscribeSessionExpired, subscribeModelSignInRequired, wide, settingsShortcut, openSettings, openOnboarding, settingsOpen,
  useAccount, useTheme, refreshAccount, showLogin, start, cancel, t,
}: AccountMenuProps) {
  // The launcher outlives the panel, so a false-to-true edge is one Settings entry:
  // re-renders, section switches and tab switches inside one open must not read again.
  const settingsWasOpen = useRef(false)
  useEffect(() => {
    if (settingsOpen && !settingsWasOpen.current) void refreshAccount()
    settingsWasOpen.current = settingsOpen
  }, [refreshAccount, settingsOpen])
  const account = useAccount(state => state)
  const colorScheme = useTheme(snapshot => snapshot.active.colorScheme)
  const [signInNotice, setSignInNotice] = useState(0)
  useEffect(() => subscribeModelSignInRequired?.(() => { setSignInNotice(value => value + 1) }), [subscribeModelSignInRequired])
  const [expiryNotice, setExpiryNotice] = useState(false)
  useEffect(() => subscribeSessionExpired?.(() => { setExpiryNotice(true) }), [subscribeSessionExpired])
  const launch = useCallback((event: MouseEvent<HTMLButtonElement>): void => {
    event.currentTarget.focus()
    openSettings()
  }, [openSettings])
  const dismissSignInNotice = useCallback((): void => { setSignInNotice(0) }, [])
  const dismissExpiryNotice = useCallback((): void => { setExpiryNotice(false) }, [])
  const closeSignIn = useCallback((): void => { showLogin(false) }, [showLogin])
  const signInWithApiKey = useCallback((): void => { showLogin(false); openOnboarding('deepseek-official') }, [openOnboarding, showLogin])
  return <div className="flex-1 min-w-0">
    {signInNotice > 0 && <Toast key={signInNotice} text={t('modelSignInRequired')} onDone={dismissSignInNotice} />}
    {expiryNotice && <Toast text={t('sessionExpired')} onDone={dismissExpiryNotice} />}
    <UiTooltip disabled={settingsOpen}>
      <TooltipTrigger asChild>
        <UiButton variant="ghost" size={wide ? 'sm' : 'icon'}
          type="button"
          className="w-full justify-start gap-[var(--dsh-sidebar-label-gap)] px-[var(--dsh-sidebar-row-padding)] font-normal has-[>svg]:px-[var(--dsh-sidebar-row-padding)] data-[collapsed=true]:size-9 data-[collapsed=true]:justify-center data-[collapsed=true]:gap-0 data-[collapsed=true]:p-0 data-[collapsed=true]:has-[>svg]:px-0"
          data-collapsed={!wide}
          aria-label={t('settings')}
          aria-keyshortcuts={settingsShortcut?.aria}
          aria-haspopup="dialog"
          aria-expanded={settingsOpen}
          onClick={launch}
        >
          <IconSettingsOutlineRegular size={wide ? 16 : 18} />
          {wide && <span className="overflow-hidden text-ellipsis whitespace-nowrap">{t('settings')}</span>}
        </UiButton>
      </TooltipTrigger>
      <TooltipContent portal={false} shortcutKeys={settingsShortcut?.keys}>{t('settings')}</TooltipContent>
    </UiTooltip>
    {account.loginVisible && !account.onboarding && <SignInDialog account={account} colorScheme={colorScheme}
      start={start} cancel={cancel} t={t}
      close={closeSignIn} useApiKey={signInWithApiKey} />}
  </div>
}
