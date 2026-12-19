import { extractTextContent } from '@deepseek-ai/dsh-llm/message'
import type { Context } from '@deepseek-ai/cordis'
import { useCallback, useEffect, useId, useMemo, useState } from 'react'
import type { FileAttachmentRef, ImageAttachmentRef } from '@deepseek-ai/dsh-attachment'
import type { PropsLocale, PropsRenderFactories, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import {
  TooltipContent, TooltipTrigger, UiTooltip, UiButton, TraceLine, TraceTitle, FileTypeIcon, fileSizeText,
  IconCheckOutlineRegular, IconChevronDownOutlineRegular, IconChevronUpOutlineRegular, IconCloseOutlineRegular,
  IconEditOutlineRegular, IconQueueOutlineRegular, IconSendOutlineRegular, IconTrashOutlineRegular, InlineEditor,
} from '@deepseek-ai/dsh-client-ui-components/client'
import type { InboxState } from '@deepseek-ai/dsh-agent/types'
import type { QueueAction } from '@deepseek-ai/dsh-api-session-controller/types'
import type { MessageId } from '@deepseek-ai/dsh-llm/types'
import type { UserTextFacts } from '../index.ts'
import { NS } from '../locales.ts'

const EMPTY_QUEUE = [] as const
const QUEUE_TEXT_FACTS: Readonly<Partial<UserTextFacts>> = {
  collapseWhitespace: true,
  trimWhitespace: true,
}

const ACTION_BTN_CLASS = 'size-6 shrink-0 text-muted-foreground'

function textOf(content: InboxState['next-turn'][number]['content']): string | null {
  if (!content.every(block => block.type === 'text')) return null
  return extractTextContent(content)
}

/** Queue operations injected by the session-scoped registration. */
export interface QueueDockInjected {
  updateQueue: (itemId: MessageId, action: QueueAction) => Promise<void>
  notify: (level: 'info' | 'error', text: string) => void
  /** Resolve one durable queued image into a session-scoped browser URL. */
  loadImage: (attachment: ImageAttachmentRef) => Promise<string>
  /**
   * Add text as new paragraphs after the Session composer's draft.
   * @returns false when the composer refused it: it is sending a message, or the Session was released.
   */
  appendToDraft: (text: string) => boolean
}

function queueAttachments(content: InboxState['next-turn'][number]['content']): Array<
  | { readonly type: 'image'; readonly attachment: ImageAttachmentRef }
  | { readonly type: 'file'; readonly attachment: FileAttachmentRef }
> {
  const attachments: Array<
    | { readonly type: 'image'; readonly attachment: ImageAttachmentRef }
    | { readonly type: 'file'; readonly attachment: FileAttachmentRef }
  > = []
  for (const block of content) {
    if (block.type === 'image') {
      const { attachment } = block as { attachment?: ImageAttachmentRef }
      if (attachment !== undefined) attachments.push({ type: 'image', attachment })
    }
    if (block.type === 'file') {
      const { attachment } = block as { attachment?: FileAttachmentRef }
      if (attachment !== undefined) attachments.push({ type: 'file', attachment })
    }
  }
  return attachments
}

/** Compact file identity used beside queue thumbnails. */
function QueueFile({ attachment, label }: { attachment: FileAttachmentRef; label: string }) {
  return (
    <span
      className="inline-flex max-w-[160px] items-center gap-1 rounded-md border border-border/70 bg-muted/60 px-1.5 py-0.5 text-xs leading-4 text-muted-foreground"
      aria-label={label}
      title={attachment.name}
    >
      <span className="inline-flex size-4 shrink-0 items-center justify-center" aria-hidden>
        <FileTypeIcon path={attachment.name} size={16} />
      </span>
      <span className="min-w-0 truncate text-foreground">{attachment.name}</span>
      <span className="shrink-0 opacity-75">{fileSizeText(attachment.bytes)}</span>
    </span>
  )
}

/** One durable queued image as a fixed-size thumbnail; a load failure keeps the empty placeholder. */
function QueueThumb({ attachment, loadImage, label }: {
  attachment: ImageAttachmentRef
  loadImage: QueueDockInjected['loadImage']
  label: string
}) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    loadImage(attachment).then(
      (resolved) => { if (alive) setUrl(resolved) },
      () => { /* placeholder retained; the durable transcript surfaces read errors */ },
    )
    return () => { alive = false }
  }, [attachment, loadImage])
  return url === null
    ? <span className="inline-block size-6 shrink-0 rounded bg-muted" aria-hidden />
    : <img className="size-6 shrink-0 rounded object-cover" src={url} alt={label} />
}

/** Full props of a dock entry: InputZone owner share + session standard kit + global seat + the locale seat. */
export type QueueDockProps = PropsRuntime<'conversation.input.dock'> & QueueDockInjected & PropsLocale<'conversation'>
  & PropsRenderFactories

/**
 * Session-owned queue strip: one item renders directly;
 * multiple items default to a collapsible count header; an empty queue renders nothing.
 */
export function QueueDock({
  useSession, useProjection, updateQueue, notify, loadImage, appendToDraft, renderFactorySlot, t,
}: QueueDockProps) {
  const inbox = useProjection('inbox') as unknown as InboxState | undefined
  const pendingSubmissions = useSession(s => s.pendingSubmissions)
  const queue = useMemo(() => {
    const rows = inbox?.['next-turn'] ?? EMPTY_QUEUE
    const inChat = new Set(pendingSubmissions.filter(item => item.placement === 'transcript').map(item => item.requestId))
    return inChat.size === 0 ? rows : rows.filter(({ source }) => (
      source.kind !== 'user' || !('rpcId' in source) || !inChat.has(source.rpcId)
    ))
  }, [inbox, pendingSubmissions])
  const pendingQueue = useMemo(() => {
    const admitted = new Set(queue.flatMap(({ source }) => (
      source.kind === 'user' && 'rpcId' in source ? [source.rpcId] : []
    )))
    return pendingSubmissions.filter(submission => (
      submission.placement === 'queued' && !admitted.has(submission.requestId)
    ))
  }, [pendingSubmissions, queue])
  const rowCount = queue.length + pendingQueue.length
  const running = useSession(s => s.running)
  const queueMutable = useSession(s => s.subagent === null || s.subagent.address.mode === 'continuable')
  const [editing, setEditing] = useState<{ id: MessageId; text: string; original: string } | null>(null)
  const [busy, setBusy] = useState<MessageId | null>(null)
  const [collapsed, setCollapsed] = useState(true)
  const listId = useId()
  const cancelEdit = useCallback((): void => { setEditing(null) }, [])
  const changeEdit = useCallback((text: string): void => {
    setEditing(current => current === null ? null : { ...current, text })
  }, [])

  useEffect(() => {
    if (rowCount === 0 && !collapsed) setCollapsed(true)
    if (editing === null || busy === editing.id || (queueMutable && queue.some(row => row.id === editing.id))) return
    if (queueMutable && editing.text.trim() !== '' && editing.text !== editing.original && !appendToDraft(editing.text)) {
      notify('error', t('queue.editFailed'))
    }
    setEditing(null)
  }, [appendToDraft, busy, collapsed, editing, notify, queue, queueMutable, rowCount, t])

  const applyAction = useCallback(async (
    itemId: MessageId,
    action: QueueAction,
    failure: string,
    succeeded?: () => void,
  ): Promise<void> => {
    setBusy(itemId)
    try {
      await updateQueue(itemId, action)
      succeeded?.()
    } catch {
      notify('error', failure)
    } finally {
      setBusy(current => current === itemId ? null : current)
    }
  }, [notify, updateQueue])

  const saveEdit = useCallback(async (): Promise<void> => {
    if (editing === null || editing.text.trim() === '') return
    await applyAction(
      editing.id,
      { kind: 'edit', content: [{ type: 'text', text: editing.text }] },
      t('queue.editFailed'),
      cancelEdit,
    )
  }, [applyAction, cancelEdit, editing, t])
  const commitEdit = useCallback((): void => { void saveEdit() }, [saveEdit])

  if (rowCount === 0) return null

  const interactionActive = queueMutable && (editing !== null || busy !== null)
  const expanded = !collapsed || interactionActive
  const listVisible = rowCount === 1 || expanded

  const buttonHandlers = { onClick: () => { setCollapsed(value => !value) } }
  return (
    <section data-queue-dock className="min-w-0 rounded-lg border bg-card p-1 text-xs text-card-foreground">
      {rowCount > 1 && (
        <UiButton variant="ghost" size="sm"
          type="button"
          className="flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-xs text-muted-foreground disabled:cursor-default disabled:opacity-60"
          aria-controls={listId}
          aria-expanded={expanded}
          disabled={interactionActive}
          {...buttonHandlers}
        >
          <span className="inline-flex size-4 shrink-0 items-center justify-center" aria-hidden>
            <IconQueueOutlineRegular />
          </span>
          <span className="tabular-nums">{t('queue.count', { n: rowCount })}</span>
          {!listVisible && pendingQueue.length > 0 && (
            <span className="text-xs text-muted-foreground" role="status">{t('queue.sending')}</span>
          )}
          <span className="ml-auto inline-flex size-4 shrink-0 items-center justify-center" aria-hidden>
            {expanded ? <IconChevronDownOutlineRegular /> : <IconChevronUpOutlineRegular />}
          </span>
        </UiButton>
      )}
      <ul id={listId} hidden={!listVisible} className="max-h-60 space-y-1 overflow-y-auto overscroll-contain p-px [scrollbar-width:thin]">
        {listVisible && queue.map((row) => {
          const attachments = queueAttachments(row.content)
          const text = textOf(row.content)
          const editHint = text === null ? t('queue.edit.unsupported') : undefined
          const steerHint = running ? undefined : t('queue.steer.unavailable')
          const saveHandlers = { onClick: () => { void saveEdit() } }
          const cancelEditHandlers = { onClick: () => { setEditing(null) } }
          const editHandlers = {
            onClick: () => {
              if (text !== null) setEditing({ id: row.id, text, original: text })
            },
          } satisfies React.ComponentProps<typeof UiButton>
          const removeHandlers = {
            onClick: () => {
              void applyAction(
                row.id,
                { kind: 'remove' },
                t('queue.removeFailed'),
              )
            },
          } satisfies React.ComponentProps<typeof UiButton>
          const steerHandlers = {
            onClick: () => {
              void applyAction(
                row.id,
                { kind: 'steer' },
                t('queue.steerFailed'),
              )
            },
          } satisfies React.ComponentProps<typeof UiButton>
          return (
            <li key={row.id} className="flex min-h-8 min-w-0 items-center gap-1 rounded-md bg-muted pr-1 pl-2">
              {rowCount === 1 && <IconQueueOutlineRegular />}
              {editing?.id === row.id
                ? (
                  <InlineEditor
                    value={editing.text}
                    label={t('queue.edit')}
                    onChange={changeEdit}
                    onSave={commitEdit}
                    onCancel={cancelEdit}
                  />
                )
                : (
                  <>
                    {attachments.length > 0 && (
                      <span className="flex shrink-0 items-center gap-1.5">
                        {attachments.map((item, index) => item.type === 'image'
                          ? (
                            <QueueThumb
                              key={`${item.attachment.attachmentId}:${index}`}
                              attachment={item.attachment}
                              loadImage={loadImage}
                              label={t('queue.image')}
                            />
                          )
                          : (
                            <QueueFile
                              key={`${item.attachment.attachmentId}:${item.attachment.name}:${index}`}
                              attachment={item.attachment}
                              label={t('queue.file', { name: item.attachment.name })}
                            />
                          ))}
                      </span>
                    )}
                    <span className="min-w-0 flex-1 truncate px-1.5">
                      {renderFactorySlot('conversation.user.text', {
                        text: extractTextContent(row.content),
                        facts: QUEUE_TEXT_FACTS,
                        interactive: false, ellipsis: true,
                      })}
                    </span>
                  </>
                )}
              {queueMutable && (
                editing?.id === row.id
                  ? (
                    <>
                      <UiTooltip delayMs={500}>
                        <TooltipTrigger asChild>
                          <UiButton variant="ghost" size="icon-sm"
                            type="button"
                            className={ACTION_BTN_CLASS}
                            aria-label={t('queue.save')}
                            disabled={busy !== null || editing.text.trim() === ''}
                            {...saveHandlers}
                          >
                            <IconCheckOutlineRegular size={14} />
                          </UiButton>
                        </TooltipTrigger>
                        <TooltipContent side="bottom" portal>{t('queue.save')}</TooltipContent>
                      </UiTooltip>
                      <UiTooltip delayMs={500}>
                        <TooltipTrigger asChild>
                          <UiButton variant="ghost" size="icon-sm"
                            type="button"
                            className={ACTION_BTN_CLASS}
                            aria-label={t('queue.cancelEdit')}
                            disabled={busy !== null}
                            {...cancelEditHandlers}
                          >
                            <IconCloseOutlineRegular size={14} />
                          </UiButton>
                        </TooltipTrigger>
                        <TooltipContent side="bottom" portal>{t('queue.cancelEdit')}</TooltipContent>
                      </UiTooltip>
                    </>
                  )
                  : (
                    <>
                      <UiTooltip delayMs={500} disabled={text === null}>
                        <TooltipTrigger asChild>
                          <UiButton variant="ghost" size="icon-sm"
                            type="button"
                            className={ACTION_BTN_CLASS}
                            aria-label={t('queue.edit')}
                            title={editHint}
                            disabled={busy !== null || text === null}
                            {...editHandlers}
                          >
                            <IconEditOutlineRegular size={14} />
                          </UiButton>
                        </TooltipTrigger>
                        <TooltipContent side="bottom" portal>{t('queue.edit')}</TooltipContent>
                      </UiTooltip>
                      <UiTooltip delayMs={500}>
                        <TooltipTrigger asChild>
                          <UiButton variant="ghost" size="icon-sm"
                            type="button"
                            className={ACTION_BTN_CLASS}
                            aria-label={t('queue.remove')}
                            disabled={busy !== null}
                            {...removeHandlers}
                          >
                            <IconTrashOutlineRegular size={14} />
                          </UiButton>
                        </TooltipTrigger>
                        <TooltipContent side="bottom" portal>{t('queue.remove')}</TooltipContent>
                      </UiTooltip>
                      <UiTooltip delayMs={500} disabled={!running}>
                        <TooltipTrigger asChild>
                          <UiButton variant="ghost" size="icon-sm"
                            type="button"
                            className={ACTION_BTN_CLASS}
                            aria-label={t('queue.steer')}
                            title={steerHint}
                            disabled={busy !== null || !running}
                            {...steerHandlers}
                          >
                            <IconSendOutlineRegular />
                          </UiButton>
                        </TooltipTrigger>
                        <TooltipContent side="bottom" portal>{t('queue.steer')}</TooltipContent>
                      </UiTooltip>
                    </>
                  )
              )}
            </li>
          )
        })}
        {listVisible && pendingQueue.map(submission => (
          <li key={submission.requestId} data-submission-echo className="flex min-h-8 min-w-0 items-center gap-1 rounded-md bg-muted pr-1 pl-2">
            {rowCount === 1 && <IconQueueOutlineRegular />}
            {submission.attachments.length > 0 && (
              <span className="flex shrink-0 items-center gap-1.5">
                {submission.attachments.map((attachment, index) => attachment.type === 'image'
                  ? (
                    <img
                      key={`${attachment.value.previewUrl}:${index}`}
                      className="size-6 shrink-0 rounded object-cover"
                      src={attachment.value.previewUrl}
                      alt={t('queue.image')}
                    />
                  )
                  : (
                    <QueueFile
                      key={`${attachment.value.attachmentId}:${attachment.value.name}:${index}`}
                      attachment={attachment.value}
                      label={t('queue.file', { name: attachment.value.name })}
                    />
                  ))}
              </span>
            )}
            <span className="min-w-0 flex-1 truncate px-1.5">
              {renderFactorySlot('conversation.user.text', {
                text: submission.text,
                facts: QUEUE_TEXT_FACTS,
                interactive: false, ellipsis: true,
              })}
            </span>
            <TraceLine status="running"><TraceTitle>{t('queue.sending')}</TraceTitle></TraceLine>
            {queueMutable && (
              <>
                <UiButton variant="ghost" size="icon-sm" type="button" className={ACTION_BTN_CLASS} aria-label={t('queue.edit')} title={t('queue.sending')} disabled>
                  <IconEditOutlineRegular size={14} />
                </UiButton>
                <UiButton variant="ghost" size="icon-sm" type="button" className={ACTION_BTN_CLASS} aria-label={t('queue.remove')} title={t('queue.sending')} disabled>
                  <IconTrashOutlineRegular size={14} />
                </UiButton>
                <UiButton variant="ghost" size="icon-sm" type="button" className={ACTION_BTN_CLASS} aria-label={t('queue.steer')} title={t('queue.sending')} disabled>
                  <IconSendOutlineRegular />
                </UiButton>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Registers queue actions backed by the session-scoped conversation service. */
export const queueDockEntry = {
  name: 'conversation-queue-dock',
  inject: ['slots', 'conversation', 'sessions', 'uiConversation'],
  apply(ctx: Context): void {
    ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
      name: 'conversation.input.dock',
      id: 'queue',
      order: 20,
      locale: NS,
      inject: (sessionId: SessionId): QueueDockInjected => {
        const actx = ctx.sessions.scope(sessionId)
        if (actx === undefined) throw new Error(`queue dock: session "${sessionId}" resolved no scope`)
        const conversation = actx.get('conversation')
        if (conversation === undefined) throw new Error('queue dock: conversation service unavailable')
        return {
          updateQueue: (itemId, action) => conversation.updateQueue(itemId, action),
          notify: (level, text) => { conversation.input.for(actx).notify(level, text) },
          loadImage: attachment => ctx.uiConversation.imageUrl(sessionId, attachment),
          appendToDraft: (text) => {
            const binding = ctx.sessions.binding(sessionId)
            return binding !== undefined
              && conversation.input.requestDraftInitialization(binding, { prompt: text, whenDraftExists: 'append' }) === 'applied'
          },
        }
      },
    }, QueueDock))
  },
}
