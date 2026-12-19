/** Confirmation shown when this page reconnects to a Host running another release. */
import clsx from 'clsx'
import { DialogContent, Dialog, UiButton, DialogFooter, DialogHeader, DialogDescription, DialogTitle } from '@deepseek-ai/dsh-client-ui-components/client'
import type { ClientReleaseChange, WebBootRelease } from '@deepseek-ai/dsh-client-modules/client'
import type { HostObservable, InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
// Type-only: pulls ui-layout's SlotMap merge (the 'shell.overlay' entry).
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'

/** Registrant-private face: the page's release change and its two decisions. */
export type HostReleasePromptInjected = {
  /** Keep this page at its boot release and stop asking about the connected Host's release. */
  dismissRelease: () => void
  /** Reload the page from the Host. */
  reloadPage: () => void
  hooks: {
    /** Host release change owned by the page's module system. */
    releaseChange: HostObservable<ClientReleaseChange | undefined>
  }
}

/** Overlay props: the root overlay owner share, the `settings` copy, and the injected face. */
export type HostReleasePromptProps =
  PropsRuntime<'shell.overlay'> & PropsLocale<'settings'> & InjectFace<HostReleasePromptInjected>

/**
 * Name both ends of one release transition: their versions when those differ, otherwise their commits.
 * @param from - release the transition starts at.
 * @param to - release the transition ends at.
 * @param unknown - text for a release or field the Host did not publish.
 * @returns the start and end text.
 */
function transitionText(from: WebBootRelease | undefined, to: WebBootRelease | undefined, unknown: string): [string, string] {
  const field = from?.version !== to?.version ? 'version' : 'commit'
  return [from?.[field] ?? unknown, to?.[field] ?? unknown]
}

/**
 * One labelled transition line. A completed transition fades its start; a pending one fades its end.
 * @param props - row label, both ends, and completion.
 * @returns the row's cells for the shared transition grid.
 */
function Transition({ label, from, to, done }: { label: string; from: string; to: string; done: boolean }) {
  return (
    <>
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className={clsx('font-mono text-xs tabular-nums', done ? 'text-muted-foreground/70' : 'font-medium text-foreground')}>{from}</span>
      <span aria-hidden="true" className={clsx('h-px flex-1', done ? 'bg-foreground/30' : 'border-t border-dashed border-muted-foreground/40')} />
      <span className={clsx('font-mono text-xs tabular-nums', done ? 'font-medium text-foreground' : 'text-muted-foreground/70')}>{to}</span>
    </>
  )
}

/**
 * Ask whether to reload after the Host changed releases; closing the dialog keeps the page.
 * The service line shows the Host's completed switch from its previous release; the page line shows the
 * switch from the page's boot release that only a reload completes.
 * @param props - the release change, both decisions, and localized copy.
 * @returns the dialog while a change is announced; otherwise nothing.
 */
export function HostReleasePrompt({ useReleaseChange, dismissRelease, reloadPage, t }: HostReleasePromptProps) {
  const change = useReleaseChange(value => value)
  if (change === undefined) return null
  const unknown = t('hostRelease.unknown')
  const [serviceFrom, serviceTo] = transitionText(change.previous, change.host, unknown)
  const [pageFrom, pageTo] = transitionText(change.page, change.host, unknown)
  return (
    <Dialog open onOpenChange={dismissRelease}>
      <DialogContent aria-label={t('hostRelease.title')} closeLabel={t('hostRelease.later')} className="flex max-h-[calc(100dvh-48px)] flex-col overflow-hidden max-w-md">
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
          <DialogHeader className="pr-6">
            <DialogTitle>{t('hostRelease.title')}</DialogTitle>
            <DialogDescription>{t('hostRelease.description')}</DialogDescription>
          </DialogHeader>
          <div>
            <div className="grid grid-cols-[auto_auto_minmax(24px,1fr)_auto] items-center gap-x-3 gap-y-2 rounded-xl border border-border/70 bg-muted/35 p-3">
              <Transition label={t('hostRelease.service')} from={serviceFrom} to={serviceTo} done />
              <Transition label={t('hostRelease.page')} from={pageFrom} to={pageTo} done={false} />
            </div>
          </div>
        </div>
        <DialogFooter>
          {/* The dialog opens without a user gesture, so focus lands on keeping the page: a pending Enter must not reload it. */}
          <UiButton type="button" variant="outline" data-modal-autofocus onClick={dismissRelease}>{t('hostRelease.later')}</UiButton>
          <UiButton type="button" onClick={reloadPage}>{t('hostRelease.reload')}</UiButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
