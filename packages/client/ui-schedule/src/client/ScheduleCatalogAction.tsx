import {
  useEffect, useMemo, useRef, useState, type KeyboardEvent,
} from 'react'
import { Popover, PopoverAnchor, PopoverContent, preservePanelFocus, UiButton,
  IconClockOutlineRegular,
  IconTrashOutlineRegular,
  useDismissOnOutsidePointer,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { ScheduleId, ScheduleCatalogEntry } from '@deepseek-ai/dsh-schedule/client'
import type { CatalogInjected } from './catalog-source.ts'
import { NS } from './locales.ts'
import { taskNextRunAt } from './task-record.ts'
import { selectSessionScheduleFacts } from './session-schedule-state.ts'
import {
  formatScheduleFrequency, nextRunParts, orderScheduleRecords, taskName,
} from './schedule-format.ts'

const ROW_BASE_CLASS = 'box-border flex min-h-12 w-full shrink-0 items-start gap-0.5 rounded-lg px-3 py-2.5 text-foreground'
const META_BASE_CLASS = 'flex min-w-0 flex-wrap items-center gap-1 text-xs leading-[15px]'

/** Full props for the Session-header Schedule catalog action. */
export type ScheduleCatalogActionProps =
  PropsRuntime<'conversation.session.header.utilities'> & PropsLocale<typeof NS> & InjectFace<CatalogInjected<ScheduleCatalogEntry> & {
    /**
     * Show one task's detail in the right Sidebar for this entry's Session.
     * @param id - Task chosen by the Session entry.
     */
    readonly openTaskDetail: (id: ScheduleId) => void
  }>

const SECOND_MS = 1_000

/**
 * Current-Session reminder catalog with durable deletion, rendered only while
 * the current Peer may list this Session's reminders.
 * @param props - the Session seats, the injected catalog and verbs, and localized copy.
 * @returns the reminder catalog action, or nothing without access.
 */
export function ScheduleCatalogAction(props: ScheduleCatalogActionProps) {
  return props.useAccess('schedule/list') ? <SessionScheduleCatalog {...props} /> : null
}

function SessionScheduleCatalog({
  sessionId, useSession, useCatalog, onDelete, onRetry, openTaskDetail, t,
}: ScheduleCatalogActionProps) {
  const openState = useSession(snapshot => snapshot.openState)
  const catalogState = useCatalog(value => value)
  const { status, deleting } = catalogState
  const { records } = useMemo(() => selectSessionScheduleFacts(catalogState, sessionId), [catalogState, sessionId])
  const visible = openState === 'open'
  const [open, setOpen] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const catalogRef = useRef<HTMLUListElement>(null)

  useDismissOnOutsidePointer(rootRef, open, setOpen, catalogRef)

  useEffect(() => {
    if (!open) return
    setNow(Date.now())
    const timer = setInterval(() => { setNow(Date.now()) }, SECOND_MS)
    return () => { clearInterval(timer) }
  }, [open])

  useEffect(() => {
    if (visible || !open) return
    setOpen(false)
  }, [visible, open])

  const rows = useMemo(() => orderScheduleRecords(records, now), [records, now])

  if (!visible) return null
  // Show the entry only once it has something to open, or a failed read to
  // retry. An empty first read must not mount a chip that the authoritative
  // answer then removes, which reads as a flash in the header.
  if (records.length === 0 && status !== 'error') return null

  // The entry is icon-only, so its accessible name is the only place the
  // reminder count reaches assistive technology. A refresh republishes
  // `loading` while retaining the rows it already lists, so the count follows
  // the known records rather than the read state: the label may go generic only
  // before the first successful read, when there is no count to name.
  const known = records.length
  const triggerLabel = known === 0
    ? t('trigger.label')
    : t(known === 1 ? 'trigger.one' : 'trigger.other', { count: known })
  // One task has no list to choose from, so its entry opens the detail directly
  // once the read settles. A refresh republishes `loading` while retaining the
  // rows, so the entry stays expandable for that read: the popover shows the
  // loading row above the records it already lists.
  const soleTask = status === 'ready' && records.length === 1 ? records[0] : undefined
  const expandable = soleTask === undefined || open
  const toggleCatalog = (): void => {
    setNow(Date.now())
    setOpen(current => !current)
  }
  const openTask = (id: ScheduleId): void => {
    setOpen(false)
    openTaskDetail(id)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (event.key !== 'Escape' || !open) return
    event.preventDefault()
    setOpen(false)
    triggerRef.current?.focus()
  }
  const buttonHandlers = {
    onClick: () => {
      if (expandable) {
        toggleCatalog()
        return
      }
      setNow(Date.now())
      openTask(soleTask.id)
    },
  } satisfies React.ComponentProps<typeof UiButton>
  const trigger = (
    <UiButton variant={expandable && open ? 'secondary' : 'ghost'} size="icon-sm"
      ref={triggerRef}
      type="button"
      className="inline-flex flex-none items-center justify-center [&_svg]:flex-none"
      data-schedule-reminder-entry=""
      aria-expanded={expandable ? open : undefined}
      aria-label={triggerLabel}
      {...buttonHandlers}
    >
      <IconClockOutlineRegular size={16} />
    </UiButton>
  )
  const buttonHandlers2 = { onClick: () => { void onRetry() } }
  const catalog = open
    ? <Popover open>
      <PopoverAnchor virtualRef={triggerRef} />
      <PopoverContent asChild align="end" role="list" collisionPadding={16}
        onOpenAutoFocus={preservePanelFocus} onCloseAutoFocus={preservePanelFocus}
        className="z-[1100] m-0 flex max-h-[min(420px,var(--radix-popover-content-available-height))] w-[min(336px,calc(100vw-32px))] list-none flex-col overflow-auto p-1">
        <ul ref={catalogRef}
          aria-label={t('list.aria')}
          onKeyDown={onKeyDown}
        >
          {status === 'loading' && <li className={ROW_BASE_CLASS} role="status">{t('list.loading')}</li>}
          {status === 'error' && <li className={ROW_BASE_CLASS}>
            <span role="alert">{t('list.error')}</span>
            <UiButton variant="ghost" size="sm" type="button" {...buttonHandlers2}>{t('list.retry')}</UiButton>
          </li>}
          {rows.map((record) => {
            const nextRunAt = taskNextRunAt(record)
            const overdue = Date.parse(nextRunAt) <= now
            // One pair per row: both halves come from this one call.
            const nextRun = nextRunParts(nextRunAt, t('time.locale'), now, t)
            const metaColor = overdue ? 'text-amber-500' : 'text-muted-foreground'
            const openHandlers = { onClick: () => { openTask(record.id) } }
            const labelHandlers = { onClick: () => { void onDelete(record.id) } }
            return (
              <li
                key={record.id}
                className={`${ROW_BASE_CLASS} relative ${overdue ? 'bg-[color-mix(in_oklab,_var(--color-amber-500)_10%,_transparent)] [@media(hover:hover)]:hover:bg-[color-mix(in_oklab,_var(--color-amber-500)_10%,_transparent)]' : '[@media(hover:hover)]:hover:bg-accent'}`}
              >
                <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
                  <UiButton variant="ghost" size="sm"
                    type="button"
                    className="block h-auto w-full p-0 text-left font-normal whitespace-normal after:content-[''] after:absolute after:inset-0 after:rounded-lg focus-visible:after:outline-2 focus-visible:after:outline-solid focus-visible:after:outline-ring focus-visible:after:-outline-offset-2"
                    aria-label={t('list.open', { title: taskName(record) })}
                    {...openHandlers}
                  >
                    <span className="text-sm leading-4.5 whitespace-normal wrap-anywhere">{taskName(record)}</span>
                  </UiButton>
                  <span
                    className={`${META_BASE_CLASS} ${metaColor}`}
                  >
                    <span>{formatScheduleFrequency(record, t)}</span>
                  </span>
                  {/* The next target states its own line instead of trailing the
                    frequency: one long weekday rule wraps, and the rows then keep
                    their names and actions on the same lines. */}
                  <span className={`${META_BASE_CLASS} ${metaColor}`}>
                    <span>{`${t('list.nextRun')} `}</span>
                    {/* The list rows and the detail both state the local stamp
                      first; the popover's clock only refreshes the parenthesized
                      distance, which ticks while it is open instead of freezing
                      at the moment the list opened. */}
                    <time dateTime={nextRunAt}>{nextRun.absolute}</time>
                    <span className="min-w-0 wrap-anywhere">{nextRun.relative}</span>
                  </span>
                </span>
                <UiButton variant="ghost" size="icon-xs"
                  type="button"
                  className="relative inline-flex flex-none items-center justify-center disabled:cursor-wait"
                  aria-label={t('delete.label', { title: taskName(record) })}
                  title={t(deleting.includes(record.id) ? 'delete.pending' : 'delete.action')}
                  disabled={deleting.includes(record.id)}
                  {...labelHandlers}
                >
                  <IconTrashOutlineRegular size={14} />
                </UiButton>
              </li>
            )
          })}
        </ul>
      </PopoverContent>
    </Popover>
    : null

  return (
    <div ref={rootRef} className="relative ml-1" onKeyDown={onKeyDown}>
      {trigger}
      {catalog}
    </div>
  )
}
