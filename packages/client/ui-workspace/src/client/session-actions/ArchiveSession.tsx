/** Archive hover button and confirmation for stopping the Session’s running work. */
import { useCallback, useState } from 'react'
import type { SessionActivity } from '@deepseek-ai/dsh-api-workspace-controller/client'
// Type-only: the family keys each provider merges; a key this program did not compile takes the generic line.
import type {} from '@deepseek-ai/dsh-agent/types'
import type {} from '@deepseek-ai/dsh-jobs/view'
import type {} from '@deepseek-ai/dsh-schedule/client'
import type {} from '@deepseek-ai/dsh-subagent/client'
import {
  DialogContent, Dialog, DialogFooter, DialogHeader, DialogDescription, DialogTitle, TooltipContent, TooltipTrigger,
  UiTooltip, UiButton, IconArchiveOutlineRegular, IconUnarchiveOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-components/client'
import type {
  ArchiveSessionInjected, SessionArchiveConfirmInjected, SessionArchiveConfirmProps, SessionArchiveConfirmRequest,
  SessionRowActionProps,
} from '../contract/slots.ts'
import { ROW_ICON_BUTTON_CLASS } from '../rows/Rows.tsx'
import { ARCHIVE_ACTIVITY_CLASS, DELETE_ACTION_CLASS, DELETE_STATUS_CLASS, RENAME_ERROR_CLASS } from '../rows/WorkspaceDialogs.tsx'

/**
 * Hover button (order 100): archive, or restore an archived row. Absent while the Session's access
 * snapshot excludes that toggle.
 * @param props - owner share, the access Hook, and the archive share.
 * @returns the button, or nothing when the caller may not toggle this Session's archival.
 */
export function ArchiveSessionRowButton({
  sessionId, useArchived, useSessionAccess, archiveSession, unarchiveSession, t,
}: SessionRowActionProps<ArchiveSessionInjected>) {
  const archived = useArchived(set => set.has(sessionId))
  const allowed = useSessionAccess(sessionId, archived ? 'workspace/unarchiveSession' : 'workspace/archiveSession')
  if (!allowed) return null
  const buttonHandlers = { onClick: () => { (archived ? unarchiveSession : archiveSession)(sessionId) } }
  return (
    <UiTooltip delayMs={500}>
      <TooltipTrigger asChild>
        <UiButton variant="ghost" size="icon-sm"
          type="button"
          className={ROW_ICON_BUTTON_CLASS}
          aria-label={t(archived ? 'menu.unarchiveSession' : 'menu.archiveSession')}
          {...buttonHandlers}
        >
          {archived ? <IconUnarchiveOutlineRegular size={14} /> : <IconArchiveOutlineRegular size={14} />}
        </UiButton>
      </TooltipTrigger>
      <TooltipContent side="bottom" portal align="end">{t(archived ? 'actions.unarchive' : 'actions.archive')}</TooltipContent>
    </UiTooltip>
  )
}

/**
 * The `shell.overlay` entry: nothing while no confirmation is pending,
 * otherwise one dialog per request (keyed by the Session). Confirming asks
 * the Host to stop the listed work and archive; cancelling leaves the
 * Session running and visible.
 * @param props - the request hook, its settlement, the stop-and-archive hop, and the locale seat.
 * @returns the open dialog, or null.
 */
export function SessionArchiveConfirmDialog({
  useArchiveRequest, settleSessionArchive, stopAndArchiveSession, t,
}: SessionArchiveConfirmProps) {
  const request = useArchiveRequest(pending => pending)
  if (request === null) return null
  return (
    <ArchiveConfirmForm
      key={request.sessionId}
      request={request}
      stopAndArchiveSession={stopAndArchiveSession}
      onSettle={settleSessionArchive}
      t={t}
    />
  )
}

/** One request's dialog: in-flight and error state die with it. */
function ArchiveConfirmForm({ request, stopAndArchiveSession, onSettle, t }: {
  request: SessionArchiveConfirmRequest
  stopAndArchiveSession: SessionArchiveConfirmInjected['stopAndArchiveSession']
  onSettle: () => void
  t: SessionArchiveConfirmProps['t']
}) {
  const [archiving, setArchiving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const close = useCallback((): void => {
    if (archiving) return
    onSettle()
  }, [archiving, onSettle])
  const confirm = useCallback((): void => {
    setArchiving(true)
    setError(null)
    stopAndArchiveSession(request.sessionId).then(() => {
      setArchiving(false)
      onSettle()
    }).catch((reason: unknown) => {
      setArchiving(false)
      setError(reason instanceof Error ? reason.message : String(reason))
    })
  }, [onSettle, request.sessionId, stopAndArchiveSession])
  return (
    <Dialog open onOpenChange={close}>
      <DialogContent className="flex max-h-[calc(100dvh-48px)] flex-col overflow-hidden" aria-label={t('archive.confirm.title')} closeLabel={t('close')}>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
          <DialogHeader className="pr-6">
            <DialogTitle>{t('archive.confirm.title')}</DialogTitle>
            <DialogDescription>{t('archive.confirm.desc', { title: request.displayTitle })}</DialogDescription>
          </DialogHeader>
          <div>
            <ul className={ARCHIVE_ACTIVITY_CLASS} aria-label={t('archive.confirm.activity')}>
              {request.activity.map((entry, index) => (
                <li key={`${entry.kind}-${String(index)}`}>{activityLine(entry, t)}</li>
              ))}
            </ul>
            {archiving && <div className={DELETE_STATUS_CLASS} role="status">{t('archive.confirm.pending')}</div>}
            {error !== null && <div className={RENAME_ERROR_CLASS} role="alert">{error}</div>}
          </div>
        </div>
        <DialogFooter>
          <UiButton type="button" variant="outline" disabled={archiving} onClick={close}>{t('cancel')}</UiButton>
          <UiButton type="button" variant="outline"
            className={DELETE_ACTION_CLASS}
            disabled={archiving}
            onClick={confirm}>
            {t('archive.confirm.action')}
          </UiButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/**
 * One family's line: its count and the items' labels (ids when a family
 * carries no label). A family this dictionary does not know — a provider
 * merged into the kind map — falls through to the generic line.
 */
function activityLine(entry: SessionActivity, t: SessionArchiveConfirmProps['t']): string {
  const items = entry.items ?? []
  const n = items.length
  const names = items.map(item => item.label ?? item.id).join(t('archive.confirm.listSeparator'))
  const plural = n === 1 ? 'one' : 'other'
  switch (entry.kind) {
    case 'turn': return t('archive.confirm.turn')
    case 'subagent': return t(`archive.confirm.subagents.${plural}`, { n, names })
    case 'job': return t(`archive.confirm.jobs.${plural}`, { n, names })
    case 'schedule': return t(`archive.confirm.schedules.${plural}`, { n, names })
    default: return t(`archive.confirm.other.${plural}`, { kind: entry.kind, n })
  }
}
