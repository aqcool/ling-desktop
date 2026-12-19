/** Session-targeted confirmation that outlives the model menu which opened it. */
import { useCallback, useState } from 'react'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { IconWarningOutlineRegular, DialogContent, Dialog, UiButton, DialogFooter, DialogHeader, DialogTitle } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { HostObservable, InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type { NS } from './locales.ts'

/** The originating Session remains the target while the dialog is open. */
export interface TeamDisableRequest {
  sessionId: SessionId
}

/** Confirmation request and Session-bound selection callbacks supplied by the plugin. */
export interface TeamDisableConfirmationInjected {
  hooks: { disableRequest: HostObservable<TeamDisableRequest | null> }
  cancelDisable: (sessionId: SessionId) => void
  disableTeam: (sessionId: SessionId) => Promise<string | null>
}

/** Root overlay props, independent of the model menu lifetime. */
export type TeamDisableConfirmationProps = PropsRuntime<'shell.overlay'>
  & InjectFace<TeamDisableConfirmationInjected> & PropsLocale<typeof NS>

/**
 * Render the requested confirmation outside the model menu.
 * @param props - request observation, command callbacks, and localized text.
 * @returns the confirmation, or nothing when no request is pending.
 */
export function TeamDisableConfirmation({ useDisableRequest, ...props }: TeamDisableConfirmationProps) {
  const request = useDisableRequest(value => value)
  if (request === null) return null
  return <DisableConfirmationForm key={request.sessionId} sessionId={request.sessionId} {...props} />
}

/** One confirmation keeps its failure visible until retry or cancellation. */
function DisableConfirmationForm({ sessionId, cancelDisable, disableTeam, t }: {
  sessionId: SessionId
  cancelDisable: TeamDisableConfirmationInjected['cancelDisable']
  disableTeam: TeamDisableConfirmationInjected['disableTeam']
  t: TeamDisableConfirmationProps['t']
}) {
  const [state, setState] = useState<{ kind: 'ready' } | { kind: 'saving' } | { kind: 'failed'; message: string }>({ kind: 'ready' })
  const saving = state.kind === 'saving'
  const cancel = useCallback((): void => {
    if (!saving) cancelDisable(sessionId)
  }, [cancelDisable, saving, sessionId])
  const confirm = useCallback((): void => {
    if (saving) return
    setState({ kind: 'saving' })
    void disableTeam(sessionId).then((failure) => {
      if (failure === null) cancelDisable(sessionId)
      else setState({ kind: 'failed', message: failure })
    }, (error: unknown) => {
      setState({ kind: 'failed', message: error instanceof Error ? error.message : String(error) })
    })
  }, [cancelDisable, disableTeam, saving, sessionId])
  return (
    <Dialog open onOpenChange={cancel}>
      <DialogContent aria-label={t('disable.title')} aria-describedby={undefined} closeLabel={t('disable.close')} className="flex max-h-[calc(100dvh-48px)] flex-col overflow-hidden max-w-md">
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
          <DialogHeader className="pr-6">
            <DialogTitle className="flex items-center gap-2"><IconWarningOutlineRegular size={18} />{t('disable.title')}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-2 text-sm leading-relaxed text-muted-foreground [&_p]:m-0">
              <p>{t('disable.description')}</p>
              <p>{t('disable.warning')}</p>
            </div>
            {state.kind === 'failed' && <p role="alert" className="m-0 text-sm text-destructive">{t('mode.failed', { message: state.message })}</p>}
          </div>
        </div>
        <DialogFooter>
          <UiButton type="button" variant="outline" disabled={saving} data-modal-autofocus onClick={cancel}>{t('disable.cancel')}</UiButton>
          <UiButton type="button" disabled={saving} onClick={confirm}>{t('disable.confirm')}</UiButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
