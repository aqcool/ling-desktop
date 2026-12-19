/** Cross-session retained reminders with local search and selection. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, MouseEvent } from 'react'
import clsx from 'clsx'
import {
  DialogContent,
  Dialog,
  DialogFooter,
  DialogHeader,
  DialogDescription,
  DialogTitle,
  TooltipContent,
  TooltipTrigger,
  UiTooltip,
  InputGroupAddon,
  InputGroupInput,
  InputGroup,
  MenuNavigation,
  DropdownMenu,
  UiButton,
  IconClockOutlineRegular,
  IconCloseOutlineRegular,
  IconEllipsisOutlineRegular,
  IconPlusOutlineRegular,
  IconSearchOutlineRegular,
  IconTrashOutlineRegular,
  IconChevronDownOutlineRegular,
  IconEditOutlineRegular,
  DropdownMenuItem,
  ReferenceIconRegular,
  DropdownMenuContent, DropdownMenuTrigger } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { HostObservable, InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type { ScheduleId, ScheduleCatalogEntry, ScheduleCreateRequest } from '@deepseek-ai/dsh-schedule/client'
import type { TaskCreateOutcome } from './TaskDetail.tsx'
import type { TaskEditorStoreProps } from './editor-store.ts'
import { taskNextRunAt, taskSessionId } from './task-record.ts'
import { TextSearchIndex } from '@deepseek-ai/dsh-util-text-search'
import type { CatalogSnapshot } from './catalog-source.ts'
import { CatalogFeedback } from './CatalogFeedback.tsx'
import { TaskDetail, useTaskDetail, type TaskDetailInjected } from './TaskDetail.tsx'
import { useRelativeClock } from './relative-clock.ts'
import { formatScheduleFrequency, nextRunParts, taskName, zoneLabel } from './schedule-format.ts'
import type { FrequencyZone } from './schedule-format.ts'
import { ScheduleEmptyIllustration } from './ScheduleEmptyIllustration.tsx'
import { ScheduleRecommendations } from './ScheduleRecommendations.tsx'
import { dialog, dialogContent, emptyHeading, emptyState, headingInset } from './task-styles.ts'

/** Injected catalog and task actions for the management page. */
export interface TaskManagerInjected extends TaskDetailInjected {
  /** Host task catalog with its query and deletion state. */
  readonly hooks: { readonly catalog: HostObservable<CatalogSnapshot<ScheduleCatalogEntry>> }
  /**
   * Start a new Session, where a reminder is created by asking the model to
   * schedule it, using the existing new-conversation action.
   */
  readonly onNewTask: () => void
  /**
   * Start a new Session with a recommended task's request prefilled, through
   * the same new-conversation action as `onNewTask`.
   * @param prompt - the recommendation's localized request.
   */
  readonly onUseRecommendation: (prompt: string) => void
  /**
   * Remove every ended Host task, after this page has confirmed the action.
   *
   * The call requests no task ids, so the Host's ended set is the one removed;
   * the page's rows are only a snapshot that a delivery can have moved. It
   * resolves once the settled outcome has been reported through the app-wide
   * notice, which is the only place the result is stated.
   * @returns resolution after the outcome is reported.
   */
  readonly onClearEnded: () => Promise<void>
  /** Create a task directly through the Host, without a model request. */
  readonly onCreateTask: (request: ScheduleCreateRequest) => Promise<TaskCreateOutcome>
}

/** Root-scoped task catalog props derived from the framework and injected actions. */
export type TaskManagerPageProps = PropsRuntime<'main'>
  & InjectFace<TaskManagerInjected>
  & TaskEditorStoreProps
  & PropsLocale<'schedule.manager'>

type StatusFilter = 'all' | ScheduleCatalogEntry['status']

/** One catalog row: its name, live schedule, and next run; selecting it reports the control that holds focus. */
function TaskRow({ record, selectedId, detailId, frequencyZone, now, t, onSelect }: {
  readonly record: ScheduleCatalogEntry
  readonly selectedId: ScheduleId | null
  readonly detailId: string
  readonly frequencyZone: FrequencyZone
  readonly now: number
  readonly t: PropsLocale<'schedule.manager'>['t']
  readonly onSelect: (id: ScheduleId, trigger: HTMLButtonElement) => void
}) {
  // One pair per row: the same absolute stamp and distance reach
  // both halves, from one formatting call.
  const muted = record.status !== 'active' && selectedId !== record.id
  const nextRunAt = taskNextRunAt(record)
  const nextRun = nextRunParts(nextRunAt, t('time.locale'), now, t)
  const select = useCallback((event: MouseEvent<HTMLButtonElement>): void => {
    onSelect(record.id, event.currentTarget)
  }, [onSelect, record.id])
  return (
    <li>
      <UiButton type="button" variant={selectedId === record.id ? 'secondary' : 'ghost'}
        className="group h-auto w-full items-start justify-start gap-3 p-2 text-left whitespace-normal has-[>svg]:px-2"
        aria-label={taskName(record)}
        aria-describedby={`${detailId}-metadata-${record.id}`}
        aria-expanded={selectedId === record.id}
        aria-controls={selectedId === record.id ? detailId : undefined}
        onClick={select}>
        <IconClockOutlineRegular className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className={clsx('truncate font-medium leading-6', muted && 'text-muted-foreground group-hover:text-foreground')}>{taskName(record)}</span>
          <span className={clsx('mt-0.5 block text-sm leading-5 wrap-anywhere [&>span+span]:before:px-0.5 [&>span+span]:before:content-["·"]',
            muted ? 'text-muted-foreground group-hover:text-muted-foreground' : 'text-muted-foreground')} id={`${detailId}-metadata-${record.id}`}>
            {record.status !== 'active'
              && <span>{t(`status.${record.status}`)}</span>}
            <span>{formatScheduleFrequency(record, t, frequencyZone)}</span>
            {record.status === 'active' && <span>
              {t('list.nextPrefix')}<time dateTime={nextRunAt}>
                {nextRun.absolute}
              </time>
              {' '}<span className="text-inherit">{nextRun.relative}</span>
            </span>}
          </span>
        </span>
      </UiButton>
    </li>
  )
}

/**
 * Render retained tasks with manual creation, inline editing, and authoritative deletion.
 * @param props - framework catalog snapshot, localized copy, and action callbacks.
 * @returns the searchable task list beside the selected task's detail.
 */
export function TaskManagerPage(props: TaskManagerPageProps) {
  const { useCatalog, onNewTask, onUseRecommendation, onClearEnded, onRetry, onCreateTask, t } = props
  const [createMenuOpen, setCreateMenuOpen] = useState(false)
  const [manualOpen, setManualOpen] = useState(false)
  const catalog = useCatalog(snapshot => snapshot)
  const { records, status } = catalog
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active')
  const [selectedId, setSelectedId] = useState<ScheduleId | null>(null)
  const [clearConfirm, setClearConfirm] = useState(false)
  const [clearMenu, setClearMenu] = useState(false)
  const [clearing, setClearing] = useState(false)
  // The rows state how long remains, so they read the shared ticking clock
  // rather than a value sampled at mount: a catalog refresh can move the target
  // this text describes.
  const now = useRelativeClock()
  const detail = useTaskDetail(props, catalog, selectedId ?? undefined)
  const { record: catalogRecord, task: selected,
    props: { id: detailId, confirmId, onConfirm: setConfirmId, onTabChange: setTab } } = detail
  const rowRef = useRef<HTMLButtonElement | null>(null)
  const createTriggerRef = useRef<HTMLButtonElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const clearTriggerRef = useRef<HTMLButtonElement | null>(null)
  // Set when the confirmation opens: its settled removal can hide the trigger
  // before the Modal returns focus, and so can another client's cleanup.
  const clearFocusPending = useRef(false)
  // Set when the removal settles: a readback superseded by `schedule/changed`
  // can publish its rows after the dialog closed, removing the trigger then.
  const clearSettled = useRef(false)
  const confirming = records.find(record => record.id === confirmId)
  // The bulk action's target and count come from the complete catalog, not from
  // the filtered rows: it removes every ended task, whatever the view shows.
  const endedCount = useMemo(
    () => records.filter(record => record.status === 'ended').length,
    [records],
  )
  const rowIndex = useMemo(() => new TextSearchIndex(
    records.filter(record => statusFilter === 'all' || record.status === statusFilter)
      .toSorted((left, right) => Date.parse(taskNextRunAt(left)) - Date.parse(taskNextRunAt(right))),
    record => ({ fuzzy: [taskName(record)], substring: [taskSessionId(record), record.prompt] }),
  ), [records, statusFilter])
  const rows = useMemo(() => rowIndex.search(search), [rowIndex, search])

  const showRecommendations = status === 'ready' && rows.length === 0 && search.trim() === ''
    && (statusFilter === 'active' || statusFilter === 'all')
  const emptyTitle = search.trim() !== '' ? 'list.noMatches'
    : statusFilter === 'paused' ? 'list.emptyPaused'
      : statusFilter === 'ended' ? 'list.emptyInactive'
        : statusFilter === 'active' ? 'list.emptyActive' : 'list.empty'
  // The list's frequency line omits a rule zone equal to the host's and otherwise names it.
  const systemZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const frequencyZone: FrequencyZone = { system: systemZone, label: zone => zoneLabel(zone, t) }

  useEffect(() => {
    // The detail focuses its own panel; with nothing selected, focus returns
    // to the control that opened it, or to the page heading once that control is gone.
    // An open confirmation owns the focus until it closes, even when a refresh
    // drops the selected task behind it.
    if (selectedId !== null || manualOpen || clearConfirm) return
    if (rowRef.current !== null) {
      const target = rowRef.current.isConnected ? rowRef.current : headingRef.current
      target?.focus()
      rowRef.current = null
    }
  }, [selectedId, manualOpen, clearConfirm])

  useEffect(() => {
    if (status !== 'ready') return
    if (selectedId !== null && selected === undefined) setSelectedId(null)
    if (confirmId !== null && confirming === undefined) setConfirmId(null)
  }, [status, selectedId, selected, confirmId, confirming])

  const closeDetails = useCallback((): void => {
    setSelectedId(null)
    setManualOpen(false)
  }, [])
  const createManually = useCallback((trigger: HTMLButtonElement | null): void => {
    rowRef.current = trigger
    setSelectedId(null); setManualOpen(true); setTab('rule')
  }, [setTab])

  // The Modal restores focus to the element it captured when it opened; the
  // trigger can be removed or rebuilt while the confirmation is open, so the
  // page points focus at the current control, or the heading when it is gone.
  // A settled removal whose readback lands later unmounts the trigger after the
  // dialog closed, which drops focus to the document body; that handoff is
  // caught by the same effect watching the ended count.
  useEffect(() => {
    if (clearConfirm) return
    if (clearFocusPending.current) {
      clearFocusPending.current = false
      const trigger = clearTriggerRef.current
      if (trigger?.isConnected === true) {
        trigger.focus()
        return
      }
      clearSettled.current = false
      headingRef.current?.focus()
      return
    }
    if (!clearSettled.current || endedCount > 0 || document.activeElement !== document.body) return
    clearSettled.current = false
    headingRef.current?.focus()
  }, [clearConfirm, endedCount])

  const confirmClearEnded = useCallback((): void => {
    // The confirmation button stays focusable while the removal runs, so a
    // second press has to be ignored here instead of by `disabled`.
    if (clearing) return
    setClearing(true)
    void onClearEnded().finally(() => {
      clearSettled.current = true
      setClearing(false)
      setClearConfirm(false)
    })
  }, [clearing, onClearEnded])

  const closeCreateMenu = useCallback((): void => { setCreateMenuOpen(false) }, [])
  const toggleCreateMenu = useCallback((): void => { setCreateMenuOpen(value => !value) }, [])
  const createFromChat = useCallback((): void => { setCreateMenuOpen(false); onNewTask() }, [onNewTask])
  const createFromMenu = useCallback((): void => {
    setCreateMenuOpen(false)
    createManually(createTriggerRef.current)
  }, [createManually])
  const createFromEmptyState = useCallback((event: MouseEvent<HTMLButtonElement>): void => {
    createManually(event.currentTarget)
  }, [createManually])
  const searchChanged = useCallback((event: ChangeEvent<HTMLInputElement>): void => { setSearch(event.target.value) }, [])
  const clearSearch = useCallback((): void => { setSearch('') }, [])
  const closeClearMenu = useCallback((): void => { setClearMenu(false) }, [])
  const toggleClearMenu = useCallback((): void => { setClearMenu(value => !value) }, [])
  const openClearConfirm = useCallback((): void => {
    setClearMenu(false)
    clearFocusPending.current = true
    setClearConfirm(true)
  }, [])
  const closeClearConfirm = useCallback((): void => { if (!clearing) setClearConfirm(false) }, [clearing])
  const dismissClearConfirm = useCallback((): void => { setClearConfirm(false) }, [])
  const showCreatedTask = useCallback((created: ScheduleCatalogEntry): void => {
    setManualOpen(false); setSearch(''); setStatusFilter('all'); setSelectedId(created.id); setTab('rule')
  }, [setTab])
  const selectRow = useCallback((id: ScheduleId, trigger: HTMLButtonElement): void => {
    rowRef.current = trigger
    setManualOpen(false)
    setSelectedId(id)
    setTab('rule')
  }, [setTab])

  return (
    <section
      className="flex size-full min-h-0 min-w-0 overflow-hidden bg-background text-sm leading-[1.6] text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      aria-label={t('title')}
      data-testid="task-manager-page"
      onKeyDown={(event) => {
        // An Escape that closed a dropdown is already consumed by the Menu's
        // document capture listener. A confirmation's own Escape reaches the
        // Modal's document bubble listener, which runs after this React handler,
        // so the `clearConfirm` guard is what keeps this page from also closing
        // the detail while the dialog closes.
        if (event.key !== 'Escape' || event.defaultPrevented || confirmId !== null || clearConfirm
          || selectedId === null && !manualOpen) return
        event.preventDefault()
        event.stopPropagation()
        closeDetails()
      }}
    >
      <div className={clsx('flex min-h-0 min-w-0 flex-1 flex-col', (selected !== undefined || manualOpen) && 'max-[761px]:hidden')}>
        <div className="min-h-0 flex-1 overflow-auto [scrollbar-gutter:stable] ">
          <div className="mx-auto box-border flex min-h-full max-w-[calc(960px+2*clamp(24px,4vw,48px))] flex-col px-[clamp(24px,4vw,48px)] pb-12 max-md:px-5">
            <header className={clsx('mb-6 flex flex-wrap items-center justify-between gap-4', headingInset)}>
              <h1 className="m-0 min-w-0 max-w-full text-xl leading-7 font-medium" ref={headingRef} tabIndex={-1}>{t('title')}</h1>
              <div className="inline-flex shrink-0" role="group" aria-label={t('host.create')}>
                <UiButton type="button" size="sm" className="rounded-r-none leading-5" onClick={onNewTask}><IconPlusOutlineRegular size={13} />{t('new.action')}</UiButton>
                <DropdownMenu open={createMenuOpen} modal={false}>
                  <MenuNavigation open={createMenuOpen} onClose={closeCreateMenu} align="end" portal autoFocus
                    listClassName="[&_[role=menuitem]]:gap-2.5 [&_[role=menuitem]]:px-3 [&_[role=menuitem]]:py-1.5"
                    anchor={<UiButton type="button" size="sm" ref={createTriggerRef}
                      className="w-8 rounded-l-none border-l border-primary-foreground/20 p-0 has-[>svg]:px-0"
                      aria-label={t('host.createMethod')} aria-haspopup="menu" aria-expanded={createMenuOpen}
                      onClick={toggleCreateMenu}>
                      <IconChevronDownOutlineRegular className="size-3" size={12} />
                    </UiButton>} entries={<>
                      <DropdownMenuItem onSelect={createFromChat}>{<ReferenceIconRegular kind="session" size={14} />}{t('host.chatCreate')}</DropdownMenuItem>
                      <DropdownMenuItem onSelect={createFromMenu}>{<IconEditOutlineRegular size={14} />}
                        {t('host.manualCreate')}
                      </DropdownMenuItem>
                    </>}>
                    {({ anchor, anchorProps, triggerProps, content }) => (
                      <span {...anchorProps}>
                        {anchor}
                        {triggerProps !== undefined && <DropdownMenuTrigger asChild><span {...triggerProps} /></DropdownMenuTrigger>}
                        {content !== undefined && <DropdownMenuContent {...content} />}
                      </span>
                    )}
                  </MenuNavigation>
                </DropdownMenu>
              </div>
            </header>
            <div className="mb-3.5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2" role="group" aria-label={t('statusFilter.label')}>
                {(['active', 'paused', 'ended', 'all'] as const).map((value) => {
                  const buttonHandlers = { onClick: () => { setStatusFilter(value) } }
                  return (
                    <UiButton variant={statusFilter === value ? 'secondary' : 'ghost'} size="sm"
                      key={value}
                      type="button"
                      className="inline-flex flex-none items-center py-0 leading-5.5 whitespace-nowrap"
                      aria-pressed={statusFilter === value}
                      {...buttonHandlers}
                    >
                      {t(value === 'all' ? 'statusFilter.all' : `status.${value}`)}
                    </UiButton>
                  )
                })}
              </div>
            </div>
            <div className="mb-4 flex items-center gap-2">
              <div role="search" className="relative min-w-0 flex-1">
                <InputGroup className="[&_input]:pr-9 [&_input]:text-sm [&_input]:shadow-none pointer-coarse:[&_input]:text-base [&_input]:placeholder:text-muted-foreground [&_input::-webkit-search-cancel-button]:hidden">
                  <InputGroupInput
                    type="search"
                    aria-label={t('search.label')}
                    placeholder={t('search.placeholder')}
                    value={search}
                    onChange={searchChanged} />
                  <InputGroupAddon><IconSearchOutlineRegular size={14} /></InputGroupAddon>
                </InputGroup>
                {search !== '' && <UiButton type="button" variant="ghost" size="icon-sm" className="absolute top-1 right-1 has-[>svg]:px-0" aria-label={t('search.clear')} onClick={clearSearch}>
                  <IconCloseOutlineRegular className="size-3.5" />
                </UiButton>}
              </div>
              {statusFilter !== 'active' && endedCount > 0 && <DropdownMenu open={clearMenu} modal={false}>
                <MenuNavigation
                  open={clearMenu}
                  onClose={closeClearMenu}
                  align="end"
                  portal
                  items={[{
                    id: 'clear-inactive', label: t(clearing ? 'clear.pending' : 'clear.action'),
                    icon: <IconTrashOutlineRegular />, danger: true,
                    disabled: clearing || status !== 'ready',
                  }]}
                  onSelect={openClearConfirm}
                  anchor={<UiTooltip disabled={clearMenu}>
                    <TooltipTrigger asChild>
                      <UiButton type="button" variant={clearMenu ? 'secondary' : 'outline'}
                        ref={clearTriggerRef}
                        size="icon" className="has-[>svg]:px-0"
                        aria-label={t('list.more')}
                        aria-haspopup="menu"
                        aria-expanded={clearMenu}
                        aria-busy={clearing}
                        onClick={toggleClearMenu}>
                        <IconEllipsisOutlineRegular />
                      </UiButton>
                    </TooltipTrigger>
                    <TooltipContent side="bottom" portal>{t('list.more')}</TooltipContent>
                  </UiTooltip>} >
                  {({ anchor, anchorProps, triggerProps, content }) => (
                    <span {...anchorProps}>
                      {anchor}
                      {triggerProps !== undefined && <DropdownMenuTrigger asChild><span {...triggerProps} /></DropdownMenuTrigger>}
                      {content !== undefined && <DropdownMenuContent {...content} />}
                    </span>
                  )}
                </MenuNavigation>
              </DropdownMenu>}
            </div>
            <div className="flex flex-[1_0_auto] flex-col">
              {selected === undefined && <CatalogFeedback status={status} populated={rows.length > 0} onRetry={onRetry} t={t} />}
              {status === 'ready' && rows.length === 0 && <div className={clsx(emptyState, !showRecommendations && 'min-h-[280px] flex-1 justify-center')} role="status">
                <ScheduleEmptyIllustration className="mb-3 h-auto w-[110px] max-w-full flex-none" />
                <h2 className={emptyHeading}>{t(emptyTitle)}</h2>
                <UiButton type="button" variant="outline" className="mt-4" onClick={createFromEmptyState}>
                  {t('empty.action')}
                </UiButton>
              </div>}
              {showRecommendations && <ScheduleRecommendations t={t} onUse={onUseRecommendation} />}
              <ul className="m-0 flex list-none flex-col gap-0.5 p-0" aria-label={t('list.label')} aria-busy={status === 'loading'}>
                {rows.map(record => (
                  <TaskRow key={record.id} record={record} selectedId={selectedId} detailId={detailId}
                    frequencyZone={frequencyZone} now={now} t={t} onSelect={selectRow} />
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
      {manualOpen ? <TaskDetail {...detail.props} onCreateTask={onCreateTask} onClose={closeDetails} onDeleted={closeDetails}
        onCreated={showCreatedTask} /> : selected !== undefined && <TaskDetail
        {...detail.props}
        task={selected}
        authoritative={catalogRecord !== undefined}
        onDeleted={closeDetails}
        onClose={closeDetails}
      />}
      <Dialog open={clearConfirm} onOpenChange={closeClearConfirm}>
        <DialogContent aria-label={t('clear.title', { count: endedCount })} closeLabel={t('clear.close')} className={'flex max-h-[calc(100dvh-48px)] flex-col overflow-hidden ' + (dialog)}>
          <div className={dialogContent}>
            <DialogHeader className="pr-6">
              <DialogTitle>{t('clear.title', { count: endedCount })}</DialogTitle>
              <DialogDescription>{t('clear.description')}</DialogDescription>
            </DialogHeader>
          </div>
          <DialogFooter><div className="flex flex-wrap justify-end gap-2">
            <UiButton type="button" variant="outline" disabled={clearing} onClick={dismissClearConfirm}>
              {t('delete.cancel')}
            </UiButton>
            <UiButton type="button" variant="destructive"
              aria-disabled={clearing}
              onClick={confirmClearEnded}>
              {t(clearing ? 'clear.pending' : 'clear.confirm')}
            </UiButton>
          </div></DialogFooter>
        </DialogContent>
      </Dialog>

    </section>
  )
}
