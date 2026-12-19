/** Installed release version in General Settings, with hidden 5-click unlock in Desktop. */
import { useCallback, useState } from 'react'
import { IconWarningOutlineRegular, DialogContent, Dialog, UiButton, DialogFooter, DialogHeader, DialogDescription, DialogTitle } from '@deepseek-ai/dsh-client-ui-components/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { DesktopChannelSource } from './desktop-channel-source.ts'

const UNLOCK_CLICKS_REQUIRED = 5

/** Channel observation and optional Desktop unlock action injected into CurrentVersionRow. */
export interface CurrentVersionRowInjected {
  hooks: { channel: DesktopChannelSource['store'] }
  unlock?: () => Promise<void>
}

/** Props for CurrentVersionRow in Web (inactive channel store, no unlock) and Desktop (live channel store + unlock). */
export type CurrentVersionRowProps =
  PropsRuntime<'settings.general.group.updates.item'> &
  PropsLocale<'settings'> &
  InjectFace<CurrentVersionRowInjected>

/**
 * Render the version embedded by the client build; clicking 5 times in Desktop opens the unlock confirmation.
 * @param props - runtime share, localized copy, and channel observation with optional Desktop unlock controls.
 * @returns the current release label and confirmation modal, or nothing when build metadata is absent.
 */
export function CurrentVersionRow({ t, useChannel, unlock }: CurrentVersionRowProps) {
  const snapshot = useChannel(value => value)
  const [clicks, setClicks] = useState(0)
  const [confirming, setConfirming] = useState(false)
  const dismiss = useCallback((): void => { setConfirming(false) }, [])
  const confirmUnlock = useCallback((): void => {
    setConfirming(false)
    /* v8 ignore next -- the confirmation renders only behind a channel state that carries the injected unlock */
    if (unlock === undefined) return
    void unlock()
  }, [unlock])
  const version = process.env.DSH_CLIENT_VERSION
  if (version === undefined) return null
  const state = snapshot.state
  const canUnlock = unlock !== undefined
    && state !== undefined
    && !state.unlocked
    && !state.changing
    && state.error === undefined
    && snapshot.pending === undefined
    && !snapshot.failed
  return (
    <>
      <div
        className="py-3.5 text-sm text-muted-foreground select-none"
        onClick={canUnlock ? () => {
          const next = clicks + 1
          if (next >= UNLOCK_CLICKS_REQUIRED) {
            setClicks(0)
            setConfirming(true)
          } else {
            setClicks(next)
          }
        } : undefined}
      >
        {t('general.currentVersion', { version })}
      </div>
      {canUnlock && (
        <Dialog open={confirming} onOpenChange={dismiss}>
          <DialogContent className="flex max-h-[calc(100dvh-48px)] flex-col overflow-hidden" aria-label={t('desktop.channel.unlock.title')} closeLabel={t('close')} backdropBlur={false}>
            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
              <DialogHeader className="pr-6">
                <DialogTitle className="flex items-center gap-2"><IconWarningOutlineRegular size={18} />{t('desktop.channel.unlock.title')}</DialogTitle>
                <DialogDescription>{t('desktop.channel.unlock.description')}</DialogDescription>
              </DialogHeader>
            </div>
            <DialogFooter>
              <UiButton type="button" variant="outline" data-modal-autofocus onClick={dismiss}>
                {t('desktop.channel.unlock.cancel')}
              </UiButton>
              <UiButton type="button"
                onClick={confirmUnlock}>
                {t('desktop.channel.unlock.confirm')}
              </UiButton>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}
