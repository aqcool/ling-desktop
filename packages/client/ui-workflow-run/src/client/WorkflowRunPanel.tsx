import {
  useCallback, useLayoutEffect, useMemo, useRef, useState,
  type FocusEvent, type MouseEvent, type ReactNode, type RefObject,
} from 'react'
import { UiButton,
  DisclosureRow, IconChevronRightOutlineRegular, StateDot,
  type DisclosureRowProps, type StateDotState,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionListState, SessionTarget } from '@deepseek-ai/dsh-api-session-controller/client'
import { shallowEqual } from '@deepseek-ai/dsh-client-store'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { SessionStatusSnapshot } from '@deepseek-ai/dsh-client-ui-session-status/client'
import type { WorkflowRunKey } from './locales.ts'
import type {
  WorkflowRunMemberData, WorkflowRunPhaseData, WorkflowRunStatus,
} from './workflow-definition.ts'

const SEPARATOR_CLASS = 'size-0.5 flex-none rounded-full  bg-muted-foreground'
const MEMBER_ROW_CLASS = 'flex min-h-6 w-full min-w-0 items-center gap-3 rounded-sm border-0 bg-transparent p-0 text-left [font:inherit] text-muted-foreground'
const MEMBER_BUTTON_CLASS = `${MEMBER_ROW_CLASS} group cursor-pointer focus-visible:outline-none`

/** Navigation action injected from the plugin's own Session Controller access. */
export interface WorkflowRunInjected {
  readonly openSession: (target: SessionTarget) => void
}

/** Complete keyed Chat renderer props. */
export type WorkflowRunPanelProps =
  PropsRuntime<'conversation.chat.node', 'workflow-run'>
  & PropsLocale<'workflowRun'>
  & WorkflowRunInjected

const STATUS_KEYS = {
  running: 'status.running',
  completed: 'status.completed',
  failed: 'status.failed',
  cancelled: 'status.cancelled',
  interrupted: 'status.interrupted',
} as const satisfies Record<WorkflowRunStatus, WorkflowRunKey>

function dotState(status: WorkflowRunStatus): StateDotState {
  switch (status) {
    case 'running': return 'ongoing'
    case 'completed': return 'done'
    case 'failed': return 'error'
    case 'cancelled':
    case 'interrupted': return 'warning'
    /* v8 ignore next -- WorkflowRunStatus is closed and every variant is handled above. */
    default: return status satisfies never
  }
}

function readablePhase(phase: string | null, t: WorkflowRunPanelProps['t']): string {
  if (phase === null) return t('phase.unassigned')
  return phase === '' ? t('phase.empty') : phase
}

function readableMember(label: string, t: WorkflowRunPanelProps['t']): string {
  return label === '' ? t('member.empty') : label
}

function statusCount(
  status: WorkflowRunStatus,
  count: number,
  t: WorkflowRunPanelProps['t'],
): string {
  return t(`statusCount.${status}`, { count })
}

function memberCount(count: number, t: WorkflowRunPanelProps['t']): string {
  return t(count === 1 ? 'run.members.one' : 'run.members.other', { count })
}

type DisclosureMode = 'clean' | 'running' | 'abnormal'

interface DisclosureFacts {
  readonly mode: DisclosureMode
  readonly activityCount: number
}

interface DisclosureState extends DisclosureFacts {
  readonly open: boolean
  readonly pendingCleanCollapse: boolean
}

interface WorkflowDisclosureState {
  readonly run: DisclosureState
  readonly phases: ReadonlyMap<string, DisclosureState>
}

type StatusDisclosureProps = Omit<DisclosureRowProps, 'expandable'>

function StatusDisclosure(props: StatusDisclosureProps) {
  return <DisclosureRow {...props} expandable />
}

function abnormal(status: WorkflowRunStatus): boolean {
  return status === 'failed' || status === 'cancelled' || status === 'interrupted'
}

function phaseDisclosureFacts(phase: WorkflowRunPhaseData): DisclosureFacts {
  const mode = phase.members.some(member => abnormal(member.status))
    ? 'abnormal'
    : phase.members.some(member => member.status === 'running') ? 'running' : 'clean'
  return { mode, activityCount: phase.members.length }
}

function runDisclosureFacts(
  status: WorkflowRunStatus,
  phases: readonly (readonly [string, DisclosureFacts])[],
): DisclosureFacts {
  const mode = abnormal(status) || phases.some(([, facts]) => facts.mode === 'abnormal')
    ? 'abnormal'
    : status === 'running' || phases.some(([, facts]) => facts.mode === 'running')
      ? 'running'
      : 'clean'
  const activityCount = phases.reduce((count, [, facts]) => count + facts.activityCount, 0)
  return { mode, activityCount }
}

function initialDisclosureState(facts: DisclosureFacts): DisclosureState {
  return { ...facts, open: facts.mode !== 'clean', pendingCleanCollapse: false }
}

function advanceDisclosureState(
  current: DisclosureState,
  facts: DisclosureFacts,
  focusWithin: boolean,
): DisclosureState {
  const sameFacts = current.mode === facts.mode && current.activityCount === facts.activityCount
  if (sameFacts) {
    if (!current.pendingCleanCollapse || focusWithin) return current
    return { ...current, open: false, pendingCleanCollapse: false }
  }
  if (facts.mode === 'clean') {
    const deferCollapse = current.open && focusWithin
    return { ...facts, open: deferCollapse, pendingCleanCollapse: deferCollapse }
  }
  if (current.mode === 'clean' || (facts.mode === 'abnormal' && current.mode !== 'abnormal')) {
    return { ...facts, open: true, pendingCleanCollapse: false }
  }
  return { ...facts, open: current.open, pendingCleanCollapse: false }
}

function focusIsWithin(element: HTMLElement | null | undefined): boolean {
  if (element === null || element === undefined) return false
  return element.contains(element.ownerDocument.activeElement)
}

function collapsePending(state: DisclosureState): DisclosureState {
  if (!state.pendingCleanCollapse) return state
  return { ...state, open: false, pendingCleanCollapse: false }
}

function existingPhaseState(
  phases: ReadonlyMap<string, DisclosureState>,
  key: string,
): DisclosureState {
  const phase = phases.get(key)
  /* v8 ignore next -- mounted phase callbacks are created from this owner map. */
  if (phase === undefined) throw new Error(`Missing disclosure state for phase ${key}`)
  return phase
}

function preventPendingHeaderFocus(event: MouseEvent<HTMLElement>): void {
  const header = event.currentTarget.querySelector('[data-disclosure-row]')
  /* v8 ignore next -- DisclosureRow always renders its header before the content. */
  if (header === null) throw new Error('Missing disclosure header')
  if (header.contains(event.target as Node)) event.preventDefault()
}

function phaseStatusSummary(members: readonly WorkflowRunMemberData[], t: WorkflowRunPanelProps['t']): string {
  const counts = new Map<WorkflowRunStatus, number>()
  for (const member of members) counts.set(member.status, (counts.get(member.status) ?? 0) + 1)
  const count = (status: WorkflowRunStatus): number => counts.get(status) ?? 0
  const active = (['running', 'failed', 'cancelled', 'interrupted'] as const)
    .filter(status => count(status) > 0)
  if (active.length === 0) return statusCount('completed', count('completed'), t)
  const visible = active.includes('interrupted') && count('completed') > 0
    ? ['completed' as const, ...active]
    : active
  return visible.map(status => statusCount(status, count(status), t)).join(' · ')
}

type ChildMode = Exclude<SessionTarget, SessionId>['mode']

function navigableMembers(
  sessions: SessionListState,
  phases: readonly WorkflowRunPhaseData[],
  parentId: SessionId,
  statuses: SessionStatusSnapshot,
): ReadonlyMap<SessionId, ChildMode> {
  const result = new Map<SessionId, ChildMode>()
  for (const phase of phases) {
    for (const member of phase.members) {
      const child = sessions.byId[member.childId]
      const identity = sessions.projectionsBySession[member.childId]?.values.subagent
      if (member.status === 'running'
        && child?.parentId === parentId && identity !== undefined && identity !== null
        && (statuses.get(child.id)?.running ?? child.running)) {
        result.set(member.childId, identity.mode)
      }
    }
  }
  return result
}

function RunHeader({ children, count, name, onToggle, open, status, t }: {
  readonly children: ReactNode
  readonly count: number
  readonly name: string
  readonly onToggle: () => void
  readonly open: boolean
  readonly status: WorkflowRunStatus
  readonly t: WorkflowRunPanelProps['t']
}) {
  return (
    <StatusDisclosure
      icon={<IconChevronRightOutlineRegular />}
      title={t('run.title', { name })}
      open={open}
      onToggle={onToggle}
      expandOnRowClick
      previewChevron={false}
      keepContentWhenOpen
      rowClassName="box-border flex h-8 w-full min-w-0 items-center gap-1.5 rounded-md bg-muted px-2 focus-visible:outline-[length:3px] focus-visible:outline-solid focus-visible:outline-[var(--ring,var(--primary))] focus-visible:-outline-offset-2"
      contentClassName="flex-1"
      contentLayoutClassName="gap-1.5"
      leadingClassName="mr-0 inline-flex h-4 w-4 flex-none items-center justify-center text-inherit"
      titleClassName="max-w-[42%] flex-none truncate text-[length:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))] leading-normal font-[510] text-inherit"
      collapsedContent={(
        <>
          <span className={SEPARATOR_CLASS} aria-hidden />
          <span className="min-w-0 flex-1 truncate text-[length:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))] leading-normal text-inherit">{memberCount(count, t)}</span>
          <span className="inline-flex h-5 flex-none items-center gap-1 overflow-hidden text-xs leading-4 font-[510] whitespace-nowrap text-inherit" data-status={status}>
            <StateDot state={dotState(status)} />
            <span>{t(STATUS_KEYS[status])}</span>
          </span>
        </>
      )}
    >
      {children}
    </StatusDisclosure>
  )
}

function MemberRow({ member, mode, openSession, parentSessionId, t }: {
  readonly member: WorkflowRunMemberData
  readonly mode: ChildMode | undefined
  readonly openSession: WorkflowRunInjected['openSession']
  readonly parentSessionId: SessionId
  readonly t: WorkflowRunPanelProps['t']
}) {
  const navigable = mode !== undefined
  const name = readableMember(member.label, t)
  const [focused, setFocused] = useState(false)
  const renderButton = navigable || focused

  const content = (
    <>
      <span className="inline-flex h-6 w-4 flex-none items-center justify-center overflow-hidden"><StateDot state={dotState(member.status)} /></span>
      <span className="flex h-6 min-w-0 flex-1 items-center overflow-hidden rounded-sm px-0.5 group-focus-visible:outline-[length:3px] group-focus-visible:outline-solid group-focus-visible:outline-[var(--ring,var(--primary))] group-focus-visible:-outline-offset-1" data-member-label-wrap><span className={`min-w-0 flex-1 truncate text-[length:var(--dsh-content-font-size,var(--text-sm))] leading-normal ${navigable ? 'font-medium text-primary no-underline group-focus-visible:underline group-focus-visible:decoration-dotted group-focus-visible:underline-offset-[3px] [@media(hover:hover)]:group-hover:underline [@media(hover:hover)]:group-hover:decoration-dotted [@media(hover:hover)]:group-hover:underline-offset-[3px]' : 'text-muted-foreground'}`} data-member-label>{name}</span></span>
      <span className="w-16 flex-none truncate text-right text-[length:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))] leading-normal text-muted-foreground" data-member-status-text>{t(STATUS_KEYS[member.status])}</span>
    </>
  )
  if (!renderButton) {
    return <div className={MEMBER_ROW_CLASS} data-member-status={member.status}>{content}</div>
  }
  const openHandlers = {
    onFocus: () => { setFocused(true) },
    onBlur: () => { setFocused(false) },
    onClick: mode !== undefined
      ? () => {
        openSession({
          parentSessionId,
          childSessionId: member.childId,
          mode,
        })
      }
      : undefined,
  } satisfies React.ComponentProps<typeof UiButton>
  return (
    <UiButton variant="ghost" size="sm"
      type="button"
      className={navigable ? MEMBER_BUTTON_CLASS : MEMBER_ROW_CLASS}
      data-member-status={member.status}
      aria-disabled={navigable ? undefined : true}
      aria-label={navigable ? t('member.open', { name }) : name}
      tabIndex={navigable ? undefined : -1}
      {...openHandlers}
    >
      {content}
    </UiButton>
  )
}

function PhaseSection({
  contentRef, onContentBlur, onToggle, open, pendingCleanCollapse,
  phase, navigable, openSession, parentSessionId, t,
}: {
  readonly contentRef: (element: HTMLDivElement | null) => void
  readonly onContentBlur: (event: FocusEvent<HTMLDivElement>) => void
  readonly onToggle: () => void
  readonly open: boolean
  readonly pendingCleanCollapse: boolean
  readonly phase: WorkflowRunPhaseData
  readonly navigable: ReadonlyMap<SessionId, ChildMode>
  readonly openSession: WorkflowRunInjected['openSession']
  readonly parentSessionId: SessionId
  readonly t: WorkflowRunPanelProps['t']
}) {
  return (
    <div
      className="min-w-0"
      onMouseDownCapture={pendingCleanCollapse ? preventPendingHeaderFocus : undefined}
    >
      <StatusDisclosure
        icon={<IconChevronRightOutlineRegular />}
        title={readablePhase(phase.phase, t)}
        open={open}
        onToggle={onToggle}
        expandOnRowClick
        previewChevron={false}
        keepContentWhenOpen
        rowClassName="box-border flex h-8 w-full min-w-0 items-center gap-1.5 focus-visible:rounded-md focus-visible:outline-[length:3px] focus-visible:outline-solid focus-visible:outline-[var(--ring,var(--primary))] focus-visible:-outline-offset-2"
        contentClassName="flex-1"
        contentLayoutClassName="gap-1.5"
        leadingClassName="mr-0 inline-flex h-4 w-4 flex-none items-center justify-center text-inherit"
        titleClassName="min-w-0 max-w-[42%] flex-[0_1_auto] truncate text-[length:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))] leading-normal text-inherit"
        collapsedContent={(
          <>
            <span className={SEPARATOR_CLASS} aria-hidden />
            <span className="min-w-0 flex-1 truncate text-[length:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))] leading-normal text-inherit" data-phase-count>{memberCount(phase.members.length, t)}</span>
            <span className="w-[132px] flex-none truncate text-right text-[length:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))] leading-normal text-inherit" data-phase-status-text>{phaseStatusSummary(phase.members, t)}</span>
          </>
        )}
      >
        <div ref={contentRef} className="flex min-w-0 flex-col gap-0.5 pl-[var(--workflow-indent)]" onBlur={onContentBlur}>
          {phase.members.map(member => (
            <MemberRow
              key={member.seq}
              member={member}
              mode={navigable.get(member.childId)}
              openSession={openSession}
              parentSessionId={parentSessionId}
              t={t}
            />
          ))}
        </div>
      </StatusDisclosure>
    </div>
  )
}

/** One phase of the run, with its content registration, blur settle, and toggle bound to its own key. */
function PhaseItem({ phase, disclosure, navigable, openSession, parentSessionId, t, contentRefs, onSettleBlur, onToggle }: {
  readonly phase: WorkflowRunPhaseData
  readonly disclosure: DisclosureState
  readonly navigable: ReadonlyMap<SessionId, ChildMode>
  readonly openSession: WorkflowRunInjected['openSession']
  readonly parentSessionId: SessionId
  readonly t: WorkflowRunPanelProps['t']
  readonly contentRefs: RefObject<Map<string, HTMLDivElement>>
  readonly onSettleBlur: (key: string, event: FocusEvent<HTMLDivElement>) => void
  readonly onToggle: (key: string) => void
}) {
  const { key } = phase
  const contentRef = useCallback((element: HTMLDivElement | null): void => {
    if (element === null) contentRefs.current.delete(key)
    else contentRefs.current.set(key, element)
  }, [contentRefs, key])
  const contentBlur = useCallback((event: FocusEvent<HTMLDivElement>): void => {
    onSettleBlur(key, event)
  }, [key, onSettleBlur])
  const toggle = useCallback((): void => { onToggle(key) }, [key, onToggle])
  return (
    <PhaseSection
      contentRef={contentRef}
      onContentBlur={contentBlur}
      onToggle={toggle}
      open={disclosure.open}
      pendingCleanCollapse={disclosure.pendingCleanCollapse}
      phase={phase}
      navigable={navigable}
      openSession={openSession}
      parentSessionId={parentSessionId}
      t={t}
    />
  )
}

/** Render one durable workflow run with status-driven run and phase disclosure. */
export function WorkflowRunPanel({ node, sessionId, useSessions, useSessionStatus, openSession, t }: WorkflowRunPanelProps) {
  const phaseFacts = useMemo(() => node.data.phases.map(phase => (
    [phase.key, phaseDisclosureFacts(phase)] as const
  )), [node.data.phases])
  const runFacts = useMemo(
    () => runDisclosureFacts(node.data.status, phaseFacts),
    [node.data.status, phaseFacts],
  )
  const totalMembers = runFacts.activityCount
  const [disclosures, setDisclosures] = useState<WorkflowDisclosureState>(() => ({
    run: initialDisclosureState(runFacts),
    phases: new Map(phaseFacts.map(([key, facts]) => [key, initialDisclosureState(facts)])),
  }))
  const runContentRef = useRef<HTMLDivElement>(null)
  const phaseContentRefs = useRef(new Map<string, HTMLDivElement>())
  const statuses = useSessionStatus(value => value)
  const navigable = useSessions(
    sessions => navigableMembers(sessions, node.data.phases, sessionId, statuses),
    shallowEqual,
  )

  // Outer hiding unmounts Phase content without a dependable blur event, so this edge settles deferred closes.
  useLayoutEffect(() => {
    setDisclosures((current) => {
      const phases = new Map<string, DisclosureState>()
      let phasesChanged = current.phases.size !== phaseFacts.length
      let phaseStartedCycle = false
      for (const [key, facts] of phaseFacts) {
        const previous = current.phases.get(key)
        const next = previous === undefined
          ? initialDisclosureState(facts)
          : advanceDisclosureState(previous, facts, focusIsWithin(phaseContentRefs.current.get(key)))
        phases.set(key, next)
        if (next !== previous) phasesChanged = true
        if (previous?.mode === 'clean'
          && (facts.mode !== 'clean' || facts.activityCount !== previous.activityCount)) {
          phaseStartedCycle = true
        }
      }
      const advancedRun = advanceDisclosureState(
        current.run,
        runFacts,
        focusIsWithin(runContentRef.current),
      )
      const run = phaseStartedCycle && runFacts.mode !== 'clean' && !advancedRun.open
        ? { ...advancedRun, open: true, pendingCleanCollapse: false }
        : advancedRun
      return run !== current.run || phasesChanged ? { run, phases } : current
    })
  }, [disclosures.run.open, phaseFacts, runFacts])

  const toggleRun = useCallback((): void => {
    setDisclosures(current => ({
      ...current,
      run: {
        ...current.run,
        open: !current.run.open,
        pendingCleanCollapse: false,
      },
    }))
  }, [])
  const togglePhase = useCallback((key: string): void => {
    setDisclosures((current) => {
      const phases = new Map(current.phases)
      const phase = existingPhaseState(phases, key)
      phases.set(key, {
        ...phase,
        open: !phase.open,
        pendingCleanCollapse: false,
      })
      return { ...current, phases }
    })
  }, [])
  const settleRunBlur = (event: FocusEvent<HTMLDivElement>): void => {
    if (event.currentTarget.contains(event.relatedTarget)) return
    setDisclosures((current) => {
      const run = collapsePending(current.run)
      return run === current.run ? current : { ...current, run }
    })
  }
  const settlePhaseBlur = useCallback((key: string, event: FocusEvent<HTMLDivElement>): void => {
    if (event.currentTarget.contains(event.relatedTarget)) return
    setDisclosures((current) => {
      const phase = existingPhaseState(current.phases, key)
      const next = collapsePending(phase)
      if (next === phase) return current
      const phases = new Map(current.phases)
      phases.set(key, next)
      return { ...current, phases }
    })
  }, [])

  return (
    <section
      className="w-full min-w-0 [--workflow-leading:16px] [--workflow-indent:calc(var(--workflow-leading)+6px)]"
      data-workflow-run
      data-run-status={node.data.status}
      onMouseDownCapture={disclosures.run.pendingCleanCollapse
        ? preventPendingHeaderFocus
        : undefined}
    >
      <RunHeader
        count={totalMembers}
        name={node.data.name}
        open={disclosures.run.open}
        onToggle={toggleRun}
        status={node.data.status}
        t={t}
      >
        <div ref={runContentRef} className="flex min-w-0 flex-col gap-1 pt-1 pl-[calc(8px+var(--workflow-indent))]" onBlur={settleRunBlur}>
          {node.data.phases.length === 0
            ? <span className="p-0 text-[length:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))] leading-normal text-muted-foreground">{t('run.empty')}</span>
            : node.data.phases.map((phase) => {
              const facts = phaseDisclosureFacts(phase)
              const disclosure = disclosures.phases.get(phase.key) ?? initialDisclosureState(facts)
              return (
                <PhaseItem
                  key={phase.key}
                  phase={phase}
                  disclosure={disclosure}
                  navigable={navigable}
                  openSession={openSession}
                  parentSessionId={sessionId}
                  t={t}
                  contentRefs={phaseContentRefs}
                  onSettleBlur={settlePhaseBlur}
                  onToggle={togglePhase}
                />
              )
            })}
        </div>
      </RunHeader>
    </section>
  )
}
