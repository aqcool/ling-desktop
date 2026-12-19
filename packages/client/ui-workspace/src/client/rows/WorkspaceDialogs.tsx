/** Workspace rename and removal dialogs, keyed by their captured request. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { DialogDescription, DialogContent, Dialog, UiButton, DialogFooter, DialogHeader, DialogTitle, UiInput } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { WorkspaceId, WorkspaceView } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { WorkspaceActionRequest, WorkspaceBrowserProps } from '../contract/slots.ts'

export const RENAME_INPUT_CLASS = 'box-border h-11 w-full px-3.5 py-[7px]'
export const RENAME_ERROR_CLASS = 'mt-2 text-xs leading-4.5 text-destructive'
export const DELETE_ACTION_CLASS = 'not-disabled:text-destructive'
export const DELETE_STATUS_CLASS = 'text-xs leading-4.5 text-muted-foreground'
export const ARCHIVE_ACTIVITY_CLASS = 'm-0 mb-2 pl-[18px] text-sm leading-5 text-foreground [&_li]:[overflow-wrap:anywhere]'

type Props = Pick<WorkspaceBrowserProps, 'renameWorkspace' | 'deleteWorkspace' | 'settleWorkspaceAction' | 't'> & {
  request: WorkspaceActionRequest
  workspaces: readonly WorkspaceView[]
}

/** @param props - captured request, current Workspace list, and existing mutations. @returns the active dialog. */
export function WorkspaceDialogs({ request, workspaces, renameWorkspace, deleteWorkspace, settleWorkspaceAction, t }: Props) {
  const composingRef = useRef(false)
  const renameTarget = request.action === 'rename' ? request : null
  const [renameDraft, setRenameDraft] = useState(request.displayTitle)
  const [renaming, setRenaming] = useState(false)
  const [renameError, setRenameError] = useState<string | null>(null)
  const renameTrimmed = renameDraft.trim()
  // Self is excluded by identity, not by title: the draft is seeded with the
  // localized label, which for an automatically titled Workspace equals its
  // own displayed title without being a conflict with itself.
  const renameDuplicate = renameTarget !== null && renameTrimmed !== ''
    && workspaces.some(w => w.workspaceId !== renameTarget.workspaceId && w.title === renameTrimmed)
  const renameBlocked = renaming || renameTrimmed === ''
    || renameTarget === null || renameTrimmed === renameTarget.storedTitle || renameDuplicate
  const closeRename = useCallback((): void => {
    if (renaming) return
    settleWorkspaceAction()
    setRenameError(null)
  }, [renaming, settleWorkspaceAction])
  const confirmRename = useCallback((): void => {
    if (renameBlocked) return
    setRenaming(true)
    setRenameError(null)
    renameWorkspace(renameTarget.workspaceId, renameTrimmed).then(() => {
      setRenaming(false)
      settleWorkspaceAction()
    }).catch((reason: unknown) => {
      setRenaming(false)
      setRenameError(reason instanceof Error ? reason.message : String(reason))
    })
  }, [renameBlocked, renameTarget, renameTrimmed, renameWorkspace, settleWorkspaceAction])

  const deleteTarget = request.action === 'delete' ? request : null
  const [deleting, setDeleting] = useState(false)
  const [deleteCommittedId, setDeleteCommittedId] = useState<WorkspaceId | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  useEffect(() => {
    if (deleteCommittedId === null
      || workspaces.some(workspace => workspace.workspaceId === deleteCommittedId)) return
    setDeleting(false)
    setDeleteCommittedId(null)
    settleWorkspaceAction()
  }, [deleteCommittedId, workspaces, settleWorkspaceAction])
  const closeDelete = useCallback((): void => {
    if (deleting) return
    settleWorkspaceAction()
    setDeleteError(null)
  }, [deleting, settleWorkspaceAction])
  const confirmDelete = useCallback((): void => {
    /* v8 ignore next -- the Modal is absent without a target and its button is disabled while deleting. */
    if (deleting || deleteTarget === null) return
    setDeleting(true)
    setDeleteCommittedId(null)
    setDeleteError(null)
    deleteWorkspace(deleteTarget.workspaceId).then(() => {
      // Keep the confirmation pending until this component has rendered the
      // committed list projection without the deleted id. Closing earlier
      // exposes one stale React frame to the next Create Workspace gesture.
      setDeleteCommittedId(deleteTarget.workspaceId)
    }).catch((reason: unknown) => {
      setDeleting(false)
      setDeleteError(reason instanceof Error ? reason.message : String(reason))
    })
  }, [deleteTarget, deleteWorkspace, deleting])

  const workspaceNameHandlers = {
    onFocus: (e) => { e.target.select() },
    onChange: (e) => { setRenameDraft(e.target.value); setRenameError(null) },
    onCompositionStart: () => { composingRef.current = true },
    onCompositionEnd: () => { composingRef.current = false },
    onKeyDown: (e) => {
      if (e.key === 'Enter' && !composingRef.current) {
        e.preventDefault()
        confirmRename()
      }
    },
  } satisfies React.ComponentProps<typeof UiInput>
  return <>
    <Dialog open={renameTarget !== null} onOpenChange={closeRename}>
      <DialogContent className="flex max-h-[calc(100dvh-48px)] flex-col overflow-hidden" aria-label={t('rename.workspace.title')} aria-describedby={undefined} closeLabel={t('close')}>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
          <DialogHeader className="pr-6">
            <DialogTitle>{t('rename.workspace.title')}</DialogTitle>
          </DialogHeader>
          <div>
            <UiInput
              className={RENAME_INPUT_CLASS}
              value={renameDraft}
              aria-label={t('field.workspaceName')}
              data-modal-autofocus
              disabled={renaming}
              {...workspaceNameHandlers}
            />
            {renameDuplicate && (
              <div className={RENAME_ERROR_CLASS} role="alert">{t('conflict.named', { name: renameTrimmed })}</div>
            )}
            {renameError !== null && <div className={RENAME_ERROR_CLASS} role="alert">{renameError}</div>}
          </div>
        </div>
        <DialogFooter>
          <UiButton type="button" variant="outline" disabled={renaming} onClick={closeRename}>{t('cancel')}</UiButton>
          <UiButton type="button" disabled={renameBlocked} onClick={confirmRename}>{t('rename')}</UiButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <Dialog open={deleteTarget !== null} onOpenChange={closeDelete}>
      <DialogContent className="flex max-h-[calc(100dvh-48px)] flex-col overflow-hidden" aria-label={t('delete.workspace')} closeLabel={t('close')}>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
          <DialogHeader className="pr-6">
            <DialogTitle>{t('delete.workspace')}</DialogTitle>
            <DialogDescription>{deleteTarget !== null && t('delete.desc', { name: deleteTarget.displayTitle })}</DialogDescription>
          </DialogHeader>
          <div>
            {deleting && <div className={DELETE_STATUS_CLASS} role="status">{t('delete.pending')}</div>}
            {deleteError !== null && <div className={RENAME_ERROR_CLASS} role="alert">{deleteError}</div>}
          </div>
        </div>
        <DialogFooter>
          <UiButton type="button" variant="outline" disabled={deleting} onClick={closeDelete}>{t('cancel')}</UiButton>
          <UiButton type="button" variant="outline"
            className={DELETE_ACTION_CLASS}
            disabled={deleting}
            onClick={confirmDelete}>
            {t('delete.workspace')}
          </UiButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>
}
