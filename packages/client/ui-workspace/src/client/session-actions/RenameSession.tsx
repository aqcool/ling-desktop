/** Rename dialog shared by Session menus, shortcuts, and title double-clicks. */
import { useCallback, useRef, useState } from 'react'
import { DialogContent, Dialog, UiButton, DialogFooter, DialogHeader, DialogTitle, UiInput } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type {
  SessionRenameDialogInjected, SessionRenameDialogProps, SessionRenameTarget,
} from '../contract/slots.ts'
import { RENAME_ERROR_CLASS, RENAME_INPUT_CLASS } from '../rows/WorkspaceDialogs.tsx'

/**
 * The `shell.overlay` entry: nothing while no rename is requested, otherwise
 * one dialog per request (keyed by the Session, so a new request starts a
 * fresh draft). Sessions have no client-side name-conflict rule (the host
 * normalizes), and unlike Workspace rename an unchanged title is NOT
 * blocked. An unnamed Session starts with an empty draft and requires a name.
 * @param props - the request hook, its settlement, the rename hop, and the locale seat.
 * @returns the open dialog, or null.
 */
export function SessionRenameDialog({ useRenameRequest, settleSessionRename, renameSession, t }: SessionRenameDialogProps) {
  const request = useRenameRequest(pending => pending)
  if (request === null) return null
  return (
    <RenameForm
      key={request.sessionId}
      request={request}
      renameSession={renameSession}
      onSettle={settleSessionRename}
      t={t}
    />
  )
}

/** One request's dialog: the draft seeds from the request on mount; in-flight and error state die with it. */
function RenameForm({ request, renameSession, onSettle, t }: {
  request: SessionRenameTarget
  renameSession: SessionRenameDialogInjected['renameSession']
  onSettle: () => void
  t: SessionRenameDialogProps['t']
}) {
  const [draft, setDraft] = useState(request.currentTitle)
  const [renaming, setRenaming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // IME composition: Enter that commits a composition must not submit.
  const composingRef = useRef(false)
  const trimmed = draft.trim()
  const blocked = renaming || trimmed === ''
  const close = useCallback((): void => {
    if (renaming) return
    onSettle()
  }, [onSettle, renaming])
  const confirm = useCallback((): void => {
    if (blocked) return
    setRenaming(true)
    setError(null)
    renameSession(request.sessionId, trimmed).then(() => {
      setRenaming(false)
      onSettle()
    }).catch((reason: unknown) => {
      setRenaming(false)
      setError(reason instanceof Error ? reason.message : String(reason))
    })
  }, [blocked, onSettle, renameSession, request.sessionId, trimmed])
  const sessionNameHandlers = {
    onFocus: (e) => { e.target.select() },
    onChange: (e) => { setDraft(e.target.value); setError(null) },
    onCompositionStart: () => { composingRef.current = true },
    onCompositionEnd: () => { composingRef.current = false },
    onKeyDown: (e) => {
      if (e.key === 'Enter' && !composingRef.current) {
        e.preventDefault()
        confirm()
      }
    },
  } satisfies React.ComponentProps<typeof UiInput>
  return (
    <Dialog open onOpenChange={close}>
      <DialogContent className="flex max-h-[calc(100dvh-48px)] flex-col overflow-hidden" aria-label={t('rename.session.title')} aria-describedby={undefined} closeLabel={t('close')}>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
          <DialogHeader className="pr-6">
            <DialogTitle>{t('rename.session.title')}</DialogTitle>
          </DialogHeader>
          <div>
            <UiInput
              className={RENAME_INPUT_CLASS}
              value={draft}
              aria-label={t('field.sessionName')}
              data-modal-autofocus
              disabled={renaming}
              {...sessionNameHandlers}
            />
            {error !== null && <div className={RENAME_ERROR_CLASS} role="alert">{error}</div>}
          </div>
        </div>
        <DialogFooter>
          <UiButton type="button" variant="outline" disabled={renaming} onClick={close}>{t('cancel')}</UiButton>
          <UiButton type="button" disabled={blocked} onClick={confirm}>{t('rename')}</UiButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
