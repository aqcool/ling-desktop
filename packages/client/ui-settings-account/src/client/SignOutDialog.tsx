/** Account sign-out confirmation with the current task impact. */
import { useCallback, useState } from 'react'
import { DialogContent, Dialog, DialogTitle, UiButton, IconCloseOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { AccountKey } from './locales.ts'

/** @param props - task impact at opening, localized copy, and account actions. @returns sign-out confirmation. */
export function SignOutDialog({ running, signOut, close, t }: {
  running: boolean | 'unknown'
  signOut: () => Promise<void>
  close: () => void
  t: (key: AccountKey) => string
}) {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const dismiss = useCallback((): void => { if (!busy) close() }, [busy, close])
  const confirm = useCallback(async (): Promise<void> => {
    setBusy(true)
    setFailed(false)
    try { await signOut(); close() }
    catch { setFailed(true) }
    finally { setBusy(false) }
  }, [close, signOut])
  const startSignOut = useCallback((): void => { void confirm() }, [confirm])
  return <Dialog open onOpenChange={dismiss}>
    <DialogContent aria-label={t('signOut')} aria-describedby={undefined} showCloseButton={false} className="flex max-h-[calc(100dvh-48px)] flex-col overflow-hidden gap-0 p-0 max-w-sm">
      <DialogTitle asChild><span className="sr-only">{t('signOut')}</span></DialogTitle>
      <div className="flex flex-col gap-2.5 p-5 pb-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="m-0 text-base font-semibold tracking-tight text-foreground">{t('signOut')}</h2>
          <UiButton variant="ghost" size="icon-sm" type="button" className="inline-flex items-center justify-center disabled:cursor-not-allowed disabled:opacity-50" aria-label={t('close')} disabled={busy} onClick={dismiss}>
            <IconCloseOutlineRegular size={14} />
          </UiButton>
        </div>
        <p className="m-0 text-sm leading-relaxed text-muted-foreground">{t(running === 'unknown' ? 'signOutUnknownDescription' : running ? 'signOutRunningDescription' : 'signOutDescription')}</p>
        {failed && <p className="m-0 text-sm leading-relaxed text-destructive" role="alert">{t('failed')}</p>}
      </div>
      <div className="flex items-center justify-end gap-2 border-t border-border/60 px-5 py-3.5">
        <UiButton type="button" variant="outline"  disabled={busy} onClick={dismiss}>{t('cancel')}</UiButton>
        <UiButton type="button"  disabled={busy}
          onClick={startSignOut}>{t('signOut')}</UiButton>
      </div>

    </DialogContent>
  </Dialog>
}
