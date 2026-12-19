/**
 * Workspace browser tree row components (figma Cell set 14:3080): pure presentational —
 * all data and callbacks arrive via props. Hover swaps (folder->chevron,
 * time->ellipsis, action buttons) are CSS-only, and a session row's clipped
 * title marquees while the row is hovered or its menu is open. Workspace row
 * menus share captured Workspace actions with right-click. Both row types
 * render the shared `contextMenu.button` factory for their menu trigger.
 * Session hover buttons use the browser's `renderSlot` for the
 * `sidebar.workspaces.session.row.action` list. Session and Workspace
 * hover cards are suppressed while their menu is open.
 */
import { useCallback, useEffect, useId, useRef, type MouseEvent } from 'react'
import clsx from 'clsx'
import type { PropsRenderSlots } from '@deepseek-ai/dsh-client-ui-slots/client'
import {
  TooltipContent, TooltipTrigger, UiTooltip, UiButton, HoverCard, IconArchiveOutlineRegular,
  MarqueeText, IconFolderCloseRegular, IconFolderOpenRegular, IconNewChatOutlineRegular, IconPinFillRegular,
  IconTriangleRightFillRegular, IconUnarchiveOutlineRegular, relativeTime, StateDot, useHoverMarquee, useRowDragPreview,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ShortcutCatalogEntry } from '@deepseek-ai/dsh-client-shortcuts/client'
import type { StateDotState } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { abbreviateHomePath } from '@deepseek-ai/dsh-util-workspace-path'
import type { WorkspaceId } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { SessionDragType, WorkspaceBrowserProps } from '../contract/slots.ts'
import type { GroupNode, SearchResultNode, SessionNode } from '../tree.ts'

/** Shared compact 24px icon button class used by row actions. */
export const ROW_ICON_BUTTON_CLASS = 'inline-flex size-6 flex-none -m-1 items-center justify-center p-0 [&>svg]:size-[14px]'

/** Touch-mode order/display marker for the pinned-session action button. */
export const ROW_PINNED_ACTION_CLASS = '[@media(hover:none)]:order-[-1] [@media(hover:none)]:[--workspace-touch-action-display:inline-flex]'

const ROW_BASE_CLASS = 'group box-border flex h-8 cursor-pointer select-none items-center rounded-md border-x-[length:var(--dsh-sidebar-paint-inset)] border-x-transparent bg-clip-padding px-2 ps-[calc(var(--dsh-sidebar-row-padding)+var(--dsh-workspace-indent,0px))] text-foreground'
const PROJECT_ROW_CLASS = `${ROW_BASE_CLASS} gap-[var(--dsh-sidebar-label-gap)] [@media(hover:hover)]:hover:bg-accent`
const SESSION_ROW_CLASS = `${ROW_BASE_CLASS} gap-0 [@media(hover:hover)]:hover:bg-accent`
const ROW_SELECTED_OR_MENU_CLASS = 'bg-accent'
const DRAG_PREVIEW_CLASS = 'bg-sidebar'
const DROP_MARKER_BG = 'linear-gradient(55deg,transparent_calc(50%-1px),var(--primary)_calc(50%-1px)_calc(50%+1px),transparent_calc(50%+1px))_0_0/5px_7px_no-repeat,linear-gradient(125deg,transparent_calc(50%-1px),var(--primary)_calc(50%-1px)_calc(50%+1px),transparent_calc(50%+1px))_0_5px/5px_7px_no-repeat,linear-gradient(var(--primary)_0_0)_4px_5px/calc(100%-4px)_2px_no-repeat'
const DROP_BEFORE_CLASS = `relative before:pointer-events-none before:absolute before:top-[-7px] before:right-[calc(4px-var(--dsh-sidebar-paint-inset))] before:left-[calc(-1*var(--dsh-sidebar-paint-inset))] before:z-[1] before:h-3 before:bg-[${DROP_MARKER_BG}] before:content-[""]`
const DROP_AFTER_CLASS = `relative after:pointer-events-none after:absolute after:right-[calc(4px-var(--dsh-sidebar-paint-inset))] after:bottom-[-7px] after:left-[calc(-1*var(--dsh-sidebar-paint-inset))] after:z-[1] after:h-3 after:bg-[${DROP_MARKER_BG}] after:content-[""]`
const SEARCH_RESULT_ROW_CLASS = 'group box-border flex min-h-12 w-full cursor-pointer flex-col items-stretch rounded-lg border-0 border-x-[length:var(--dsh-sidebar-paint-inset)] border-x-transparent bg-transparent bg-clip-padding ps-[var(--dsh-sidebar-row-padding)] pe-[calc(var(--dsh-sidebar-row-padding)-var(--dsh-sidebar-paint-inset))] py-1 text-left text-foreground [@media(hover:hover)]:hover:bg-accent'
const SEARCH_RESULT_HEADING_CLASS = 'flex min-w-0 items-center'
const SEARCH_RESULT_TITLE_CLASS = 'mx-[var(--dsh-sidebar-label-gap)] min-w-0 flex-[0_1_auto] truncate text-[length:var(--ui-font-size,14px)] leading-5'
const SEARCH_RESULT_META_CLASS = 'ml-[calc(16px+var(--dsh-sidebar-label-gap))] flex min-w-0 items-center gap-1.5'
const SEARCH_RESULT_WORKSPACE_CLASS = 'max-w-[40%] flex-none truncate text-xs leading-4 text-muted-foreground only:max-w-full'
const SEARCH_RESULT_SNIPPET_CLASS = 'min-w-0 flex-1 truncate text-xs leading-4 text-muted-foreground'
const SLOT_BASE_CLASS = 'h-5 w-4 flex-none items-center justify-center text-muted-foreground'
const SLOT_CLASS = `inline-flex ${SLOT_BASE_CLASS}`
const ARROW_CLASS = 'transition-transform duration-150 ease-[var(--ease-in-out)] motion-reduce:animate-none motion-reduce:transition-none'
const PROJECT_TEXT_CLASS = 'flex min-w-0 flex-1 flex-col gap-0.5'
const TITLE_CLASS = 'min-w-0 truncate text-[length:var(--ui-font-size,14px)] leading-5'
const TIME_CLASS = 'me-[-1px] flex-none text-xs leading-4 text-muted-foreground'
const PIN_INDICATOR_CLASS = 'ml-1.5 inline-flex h-5 w-4 flex-none items-center justify-center text-muted-foreground'
const ROW_ACTIONS_CLASS = 'hidden flex-none items-center gap-3 [@media(hover:hover)]:group-hover:inline-flex [@media(hover:none)]:inline-flex'
const ROW_QUICK_ACTIONS_CLASS = 'contents [@media(hover:none)]:[&>[data-slot]>*]:[display:var(--workspace-touch-action-display,none)] [@media(hover:none)]:[&>[data-slot]>[data-slot-item]>*]:[display:var(--workspace-touch-action-display,none)]'
const ROW_RESTING_CLASS = 'inline-flex flex-none items-center gap-1.5 text-muted-foreground'
const HOVER_CONTENT_CLASS = 'flex flex-col gap-2'
const HOVER_TITLE_CLASS = 'break-words text-[length:var(--ui-font-size,14px)] leading-5 text-foreground'
const HOVER_PATH_CLASS = 'break-all text-xs leading-4 text-muted-foreground'
const HOVER_TIME_CLASS = 'text-xs leading-4 text-muted-foreground'
const HOVER_STATUS_CLASS = 'flex items-center gap-2 text-xs leading-5 text-muted-foreground'

/** Sidebar-owned layout values needed by row copies mounted outside the sidebar. */
const DRAG_PREVIEW_PROPERTIES = [
  '--dsh-sidebar-row-padding',
  '--dsh-sidebar-label-gap',
  '--dsh-sidebar-paint-inset',
] as const

/** Drag data type carrying a dragged Session row's id. */
const SESSION_DRAG_TYPE: SessionDragType = 'application/x-dsh-session'

/** The standard locale seat, prop-passed from the browser root. */
type RowTranslate = WorkspaceBrowserProps['t']

/**
 * Child-seat renderer threaded from the browser root: the row's action lists,
 * its leading and trailing decorations, and its hover-card section. The leading
 * seat is rendered only while the row's primary state is idle, so a status dot and a
 * leading occupant never share the row; the hover seat only while the row's
 * card is open.
 */
type RowRenderSlots = PropsRenderSlots<
  | 'sidebar.workspaces.session.row.action'
  | 'sidebar.session.row.trailing'
  | 'sidebar.session.row.leading'
  | 'sidebar.session.row.hover'
>['renderSlot']

/** Row display title: blank rows show the localized New Session label. */
function displayTitle(node: SessionNode, t: RowTranslate): string {
  return node.blank ? t('session.new') : (node.title || t('session.untitled'))
}

/** Localized compact relative time ("刚刚"/"5分钟" in zh, "now"/"5min" in en). */
function timeLabel(updatedAt: number, now: number, t: RowTranslate): string {
  const { unit, n } = relativeTime(updatedAt, now)
  return unit === 'now' ? t('time.now') : t(`time.${unit}`, { n })
}

/** Hover-card variant: distances wrap in the ago template; the now bucket stays bare (no "now ago"). */
function hoverTimeLabel(updatedAt: number, now: number, t: RowTranslate): string {
  const { unit, n } = relativeTime(updatedAt, now)
  return unit === 'now' ? t('time.now') : t('time.ago', { t: t(`time.${unit}`, { n }) })
}

/**
 * Absolute creation time through the dictionary's date template (the message
 * clock pattern): `toLocaleString` would follow the browser language, not the
 * app locale, and produce mixed-language text after a switch.
 */
function createdLabel(createdAt: number, t: RowTranslate): string {
  const d = new Date(createdAt)
  const pad2 = (v: number): string => String(v).padStart(2, '0')
  const date = t('date.ymd', { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() })
  return t('hover.created', { time: `${date} ${pad2(d.getHours())}:${pad2(d.getMinutes())}` })
}

/** Hover-card body: workspace title, display directory path, absolute creation time. */
function WorkspaceHoverContent({ label, cwd, createdAt, t }: {
  label: string
  cwd: string | undefined
  createdAt: number
  t: RowTranslate
}) {
  return (
    <div className={HOVER_CONTENT_CLASS}>
      <div className={HOVER_TITLE_CLASS}>{label}</div>
      <div className={HOVER_PATH_CLASS}>{cwd}</div>
      <div className={HOVER_TIME_CLASS}>{createdLabel(createdAt, t)}</div>
    </div>
  )
}

/**
 * Row drag wiring supplied by the tree owner. `drop` reports the half of the
 * row where the pointer released so the owner can resolve an insert anchor.
 */
export interface RowDragProps {
  /** Start dragging this row. */
  start: () => void
  /** A compatible row drag is in flight. */
  active: boolean
  /** Current marker on this row: insert line above, below, or none. */
  marker: 'before' | 'after' | null
  /** Report the hovered half while a compatible drag passes over this row. */
  hover: (half: 'before' | 'after') => void
  drop: (half: 'before' | 'after') => void
  /**
   * End the drag.
   * @param claimed - another drop target accepted the Session as a copy; the owner discards the insert marker.
   */
  end: (claimed: boolean) => void
}

/** Drag lifecycle owned by a workspace row; its enclosing group owns hit testing. */
interface WorkspaceRowDragProps {
  start: () => void
  end: () => void
}

/** Pointer-position half of a row (insert line above or below). */
function rowHalf(e: { clientY: number; currentTarget: HTMLElement }): 'before' | 'after' {
  const rect = e.currentTarget.getBoundingClientRect()
  return e.clientY < rect.top + rect.height / 2 ? 'before' : 'after'
}

/** Owner props of one Workspace header row; the access Hooks are the browser root's own standard seats. */
type ProjectRowItemProps = {
  group: GroupNode
  newShortcut?: ShortcutCatalogEntry | undefined
  containsCurrentDescendant?: boolean
  onToggle: () => void
  onCreate: (workspaceId: WorkspaceId) => void
  /** Present only for real Workspace rows in the grouped view. */
  drag?: WorkspaceRowDragProps | undefined
  /** Host account home; POSIX home-rooted hover paths display as `~`. */
  home?: string | undefined
  t: RowTranslate
} & Pick<WorkspaceBrowserProps, 'useWorkspaceAccess' | 'renderFactorySlot' | 'useContextMenuOpener' | 'useContextMenu'>

/** The header actions one row offers; an absent create offers no New Session button. */
interface ProjectRowActions {
  readonly create?: (() => void) | undefined
  readonly reorder: boolean
}

/**
 * Project (workspace) header row: folder + title;
 * hover reveals the chevron and, on a real Workspace, the create button;
 * dwelling on a real Workspace shows its hover card. The ungrouped bucket
 * has neither, because it has no backing Workspace to start a Session in.
 * `containsCurrent` arrives on the node (derivation fact, no renderer scan).
 * Create and drag follow the Workspace access snapshot. Menu providers own
 * their access checks; the ungrouped bucket has no Workspace menu.
 * @param props.group - derived group node.
 * @param props.containsCurrentDescendant - highlight an ancestor even when its subtree is collapsed.
 * @param props.onToggle - expand/collapse the group.
 * @param props.onCreate - start a frontend Session inside the given Workspace.
 * @param props.drag - optional workspace-row drag wiring.
 * @param props.home - host account home for POSIX hover-path abbreviation.
 * @param props.t - the browser root's locale seat.
 * @returns the row element.
 */
export function ProjectRowItem(props: ProjectRowItemProps) {
  const workspaceId = props.group.workspaceId
  return workspaceId === undefined
    ? <UngroupedProjectRow {...props} />
    : <WorkspaceProjectRow {...props} workspaceId={workspaceId} />
}

/** The ungrouped bucket's header: no backing Workspace to start a Session in or reorder. */
function UngroupedProjectRow(props: ProjectRowItemProps) {
  return <ProjectRow {...props} actions={{ reorder: false }} />
}

/** A real Workspace's header: every action asks that Workspace's resource. */
function WorkspaceProjectRow({ workspaceId, ...props }: ProjectRowItemProps & { workspaceId: WorkspaceId }) {
  const { useWorkspaceAccess } = props
  const create = useWorkspaceAccess(workspaceId, 'session/create')
  const actions: ProjectRowActions = {
    create: create ? () => { props.onCreate(workspaceId) } : undefined,
    reorder: useWorkspaceAccess(workspaceId, 'workspace/insertBefore'),
  }
  return <ProjectRow {...props} actions={actions} />
}

function ProjectRow({
  group, containsCurrentDescendant = false, onToggle, drag: offeredDrag, home, newShortcut, t, actions,
  renderFactorySlot, useContextMenuOpener, useContextMenu,
}: Omit<ProjectRowItemProps, 'onCreate'> & { actions: ProjectRowActions }) {
  const { getTriggerProps } = useContextMenu()
  const drag = actions.reorder ? offeredDrag : undefined
  const create = actions.create
  const row = group
  // The ungrouped bucket has no workspace title: its label is dictionary copy.
  const label = row.workspaceId === undefined ? t('group.ungrouped') : row.label
  const active = containsCurrentDescendant || (group.expanded && group.containsCurrent)
  // The row's gesture and its button share one opener id, so a menu for the
  // same Workspace opened elsewhere leaves this row unchanged.
  const menuOpener = useId()
  const menuOpen = useContextMenuOpener(opener => opener === menuOpener)
  const dragPreview = useRowDragPreview(DRAG_PREVIEW_CLASS, DRAG_PREVIEW_PROPERTIES)
  const workspaceMenuTarget = row.workspaceId !== undefined && row.cwd !== undefined
    ? { workspaceId: row.workspaceId, path: row.cwd } : undefined
  const ariaHandlers = { onClick: (e) => { e.stopPropagation(); create?.() } } satisfies React.ComponentProps<typeof UiButton>
  const ownRow = (
    <div
      className={clsx(PROJECT_ROW_CLASS, menuOpen && ROW_SELECTED_OR_MENU_CLASS)}
      data-row-key={`workspace:${group.key}`}
      role="treeitem"
      aria-expanded={row.expanded}
      onClick={onToggle}
      {...getTriggerProps(workspaceMenuTarget === undefined
        ? undefined
        : { kind: 'workspace', value: { ...workspaceMenuTarget, displayTitle: label } }, undefined, menuOpener)}
      draggable={drag !== undefined}
      onDragStart={drag === undefined
        ? undefined
        : (e) => {
          e.dataTransfer.effectAllowed = 'move'
          e.dataTransfer.setData('text/plain', row.key)
          drag.start()
          dragPreview.start(e)
        }}
      onDragEnd={() => { if (dragPreview.clear()) drag?.end() }}
    >
      <span className={clsx(SLOT_CLASS, '[@media(hover:hover)]:group-hover:hidden', active && 'text-primary')}>
        {row.expanded ? <IconFolderOpenRegular /> : <IconFolderCloseRegular />}
      </span>
      <span className={clsx(SLOT_BASE_CLASS, 'hidden [@media(hover:hover)]:group-hover:inline-flex')}>
        <IconTriangleRightFillRegular size={16} className={clsx(ARROW_CLASS, row.expanded && 'rotate-90')} />
      </span>
      <span className={PROJECT_TEXT_CLASS}>
        <span className={TITLE_CLASS}>{label}</span>
      </span>
      <span className={clsx(ROW_ACTIONS_CLASS, 'h-5 [@media(hover:none)]:group-aria-[expanded=false]:hidden', menuOpen && 'inline-flex')}>
        {workspaceMenuTarget !== undefined && (
          renderFactorySlot('contextMenu.button', {
            target: { kind: 'workspace', value: { ...workspaceMenuTarget, displayTitle: label } },
            label: t('actions.workspace.aria', { name: label }),
            size: 'row',
            opener: menuOpener,
          })
        )}
        {create !== undefined && (
          <UiTooltip delayMs={500}>
            <TooltipTrigger asChild>
              <UiButton variant="ghost" size="icon-sm"
                type="button"
                className={ROW_ICON_BUTTON_CLASS}
                aria-keyshortcuts={newShortcut?.aria}
                aria-label={t('actions.newSession.aria', { name: label })}
                {...ariaHandlers}
              >
                <IconNewChatOutlineRegular size={14} />
              </UiButton>
            </TooltipTrigger>
            <TooltipContent side="bottom" portal align="end" shortcutKeys={newShortcut?.keys}>{t('actions.newSession')}</TooltipContent>
          </UiTooltip>
        )}
      </span>
    </div>
  )
  // The ungrouped bucket has no backing Workspace: no card to show.
  if (row.createdAt === undefined) return ownRow
  return (
    <HoverCard
      anchor={ownRow}
      content={<WorkspaceHoverContent
        label={row.label}
        cwd={row.cwd === undefined ? undefined : abbreviateHomePath(row.cwd, home)}
        createdAt={row.createdAt}
        t={t}
      />}
      openDelayMs={800}
      grouped
      disabled={menuOpen}
      copyText={row.cwd}
      copyLabel={t('copy')}
      copiedLabel={t('hover.copied')}
    />
  )
}

/* v8 ignore next 3 -- closed-union backstop; only reached if the status is forged */
function assertNever(value: never): never {
  throw new Error(`unknown pending interaction: ${String(value)}`)
}

interface SessionStatus {
  state: StateDotState
  label: string
  /** Compact text that replaces the Session row's update time. */
  trailingLabel?: string
}

/**
 * Session status presentation; pending interaction is primary and live activity
 * outranks completion reminders.
 */
function sessionStatuses(
  node: Pick<SessionNode, 'pendingInteraction' | 'running' | 'runningSubagentCount' | 'completed' | 'failed'>,
  t: RowTranslate,
): readonly [SessionStatus, ...SessionStatus[]] {
  const subagents: SessionStatus | undefined = node.runningSubagentCount === 0
    ? undefined
    : {
      state: 'ongoing',
      label: t(
        node.runningSubagentCount === 1
          ? 'status.subagentsRunning.one'
          : 'status.subagentsRunning.other',
        { n: node.runningSubagentCount },
      ),
    }
  let pending: SessionStatus | undefined
  switch (node.pendingInteraction) {
    case 'approval':
      pending = {
        state: 'warning',
        label: t('status.waitingApproval'),
        trailingLabel: t('status.compact.approval'),
      }
      break
    case 'plan-review':
      pending = {
        state: 'warning',
        label: t('status.planReview'),
        trailingLabel: t('status.compact.planReview'),
      }
      break
    case 'question':
      pending = {
        state: 'warning',
        label: t('status.waitingAnswer'),
        trailingLabel: t('status.compact.answer'),
      }
      break
    case undefined: break
    /* v8 ignore next -- closed PendingInteractionStatus union */
    default: return assertNever(node.pendingInteraction)
  }
  const completion: SessionStatus = node.failed
    ? { state: 'error', label: t('status.failed') }
    : { state: 'done', label: t('status.unread') }
  const unread: SessionStatus[] = node.completed ? [completion] : []
  if (pending !== undefined) return subagents === undefined ? [pending, ...unread] : [pending, subagents, ...unread]
  if (node.running) {
    const primary: SessionStatus = { state: 'ongoing', label: t('status.running') }
    return subagents === undefined ? [primary, ...unread] : [primary, subagents, ...unread]
  }
  if (subagents !== undefined) return [subagents, ...unread]
  if (node.completed) return [completion]
  return [{ state: 'idle', label: t('status.idle') }]
}

/** Primary status dot plus every status's screen-reader label, shared by the search and session rows. */
function SessionStatusDots({ statuses }: { statuses: readonly [SessionStatus, ...SessionStatus[]] }) {
  return (
    <>
      <StateDot state={statuses[0].state} />
      {statuses.map(status => (
        <span className="sr-only" key={status.label}>{status.label}</span>
      ))}
    </>
  )
}

/** Non-interactive pinned-row marker; the enclosing row remains the only action. */
function PinnedIndicator({ t, inResting = false }: { t: RowTranslate; inResting?: boolean }) {
  const label = t('row.pinned')
  return (
    <span
      className={clsx(
        PIN_INDICATOR_CLASS,
        inResting && 'ml-0 [@media(hover:none)]:group-has-[button[class*="order-[-1]"]]:hidden',
      )}
      role="img"
      aria-label={label}
      title={label}
    >
      <IconPinFillRegular size={14} />
    </span>
  )
}

/**
 * Hover-card body: full title, display working directory, relative time, the Session's own scheduled-task
 * section, and every relevant live status. The task section sits above the
 * status lines so they stay the card's trailing status line.
 */
function SessionHoverContent({ node, cwd, now, renderSlot, t }: {
  node: SessionNode
  /** Display working directory; absent omits the line. */
  cwd: string | undefined
  now: number
  renderSlot: RowRenderSlots
  t: RowTranslate
}) {
  // Archived rows show live activity but suppress idle and unread reminders.
  const statuses = sessionStatuses(node.archived ? { ...node, completed: false } : node, t)
    .filter(status => !(node.archived && status.state === 'idle'))
  return (
    <div className={HOVER_CONTENT_CLASS}>
      <div className={HOVER_TITLE_CLASS}>{displayTitle(node, t)}</div>
      {cwd !== undefined && <div className={HOVER_PATH_CLASS}>{cwd}</div>}
      {/* Same placeholder rule as the row's trailing cell: no timestamp
          before the first prompt. */}
      {!node.blank && <div className={HOVER_TIME_CLASS}>{hoverTimeLabel(node.updatedAt, now, t)}</div>}
      {renderSlot('sidebar.session.row.hover', { sessionId: node.id })}
      {statuses.map(status => (
        <div className={HOVER_STATUS_CLASS} key={status.label}>
          <StateDot state={status.state} />
          <span>{status.label}</span>
        </div>
      ))}
      {node.archived && (
        <div className={clsx(HOVER_STATUS_CLASS, '[&_svg]:mx-[-4px] [&_svg]:shrink-0')}>
          <IconArchiveOutlineRegular size={14} />
          <span>{t('row.archived')}</span>
        </div>
      )}
    </div>
  )
}

/**
 * One flat search result: title, Workspace context, and optional content
 * excerpt. Search navigation opens the session only; it does not address an
 * event inside the conversation. Archived rows carry a hover unarchive
 * button, because search is where the filter surfaces them for recovery.
 * @param props.result - merged local/content search row.
 * @param props.currentId - selected session id.
 * @param props.onOpen - open the selected session.
 * @param props.onUnarchive - unarchive an archived result row.
 * @param props.useSessionAccess - the browser root's Session access Hook; the restore control
 * appears only while the snapshot allows `workspace/unarchiveSession` for that Session.
 * @param props.t - Workspace-browser translation seat.
 * @returns the result row.
 */
export function SearchResultItem({
  result, currentId, onOpen, onUnarchive, useSessionAccess, t,
}: {
  result: SearchResultNode
  currentId: string | undefined
  onOpen: (id: SearchResultNode['id']) => void
  onUnarchive: (id: SearchResultNode['id']) => void
  t: RowTranslate
} & Pick<WorkspaceBrowserProps, 'useSessionAccess'>) {
  const selected = result.id === currentId
  const canUnarchive = useSessionAccess(result.id, 'workspace/unarchiveSession')
  const statuses = sessionStatuses(result, t)
  const primaryStatus = statuses[0]
  const unarchiveSessionHandlers = {
    onClick: (e) => { e.stopPropagation(); onUnarchive(result.id) },
  } satisfies React.ComponentProps<typeof UiButton>
  return (
    <div
      className={clsx(SEARCH_RESULT_ROW_CLASS, selected && ROW_SELECTED_OR_MENU_CLASS)}
      role="treeitem"
      aria-selected={selected}
      aria-description={result.archived ? t('toast.archivedNotOpenable') : undefined}
      onClick={() => { onOpen(result.id) }}
    >
      <span className={SEARCH_RESULT_HEADING_CLASS}>
        {/* Like session rows, the leading slot owns every row marker; on
            archived rows it stays blank — the grayed row carries the
            archived look. */}
        <span className={SLOT_CLASS}>
          {!result.archived && primaryStatus.state !== 'idle' && (
            <SessionStatusDots statuses={statuses} />
          )}
        </span>
        <span className={clsx(SEARCH_RESULT_TITLE_CLASS, result.archived && 'text-muted-foreground')}>{result.title || t('session.untitled')}</span>
        {result.archived && canUnarchive && (
          <span className={clsx(ROW_ACTIONS_CLASS, 'ml-auto')}>
            <UiTooltip delayMs={500}>
              <TooltipTrigger asChild>
                <UiButton variant="ghost" size="icon-sm"
                  type="button"
                  className={ROW_ICON_BUTTON_CLASS}
                  aria-label={t('menu.unarchiveSession')}
                  {...unarchiveSessionHandlers}
                >
                  <IconUnarchiveOutlineRegular size={14} />
                </UiButton>
              </TooltipTrigger>
              <TooltipContent side="bottom" portal align="end">{t('actions.unarchive')}</TooltipContent>
            </UiTooltip>
          </span>
        )}
      </span>
      <span className={SEARCH_RESULT_META_CLASS}>
        <span className={clsx(SEARCH_RESULT_WORKSPACE_CLASS, result.archived && 'text-muted-foreground')}>{result.workspace || t('group.ungrouped')}</span>
        {result.snippet !== undefined && (
          <span className={clsx(SEARCH_RESULT_SNIPPET_CLASS, result.archived && 'text-muted-foreground')}>{result.snippet}</span>
        )}
      </span>
    </div>
  )
}

/**
 * One top-level 32px session row: leading 16px cell (status dot, or the
 * leading seat while the row's primary state is idle), title, relative time or
 * compact pending label, and the row actions menu. A row that owns a state dot
 * keeps that cell and renders no seat, so an ambient automation mark never
 * appears beside the row's own state dot. An archived row keeps the cell blank:
 * neither marker renders there, and its live status stays on the hover card.
 * The row accepts Tab focus and opens with unmodified Enter or Space; descendant controls
 * handle their own activation without opening the row.
 * @param props.node - derived session node.
 * @param props.currentId - selected session id (row highlight).
 * @param props.now - epoch ms for relative-time formatting.
 * @param props.onOpen - open a session by id.
 * @param props.onRenameRequest - open the rename dialog from a title double-click (id + current title);
 * called only after a single press on the title since the window last lost focus.
 * @param props.renderSlot - child-seat renderer for the row's action lists
 * (`sidebar.workspaces.session.menu.item` / `sidebar.workspaces.session.row.action`),
 * its leading and trailing decorations, and its hover-card section.
 * @param props.onReveal - scroll the given row into view after search navigation, then acknowledge it.
 * @param props.drag - optional row-drag target wiring; blank rows, and rows whose access excludes
 * `workspace/insertSessionBefore`, cannot start a drag.
 * @param props.home - host account home for POSIX hover-path abbreviation.
 * @param props.useSessionAccess - the browser root's Session access Hook; the title double-click
 * renames only while it allows `session/rename`.
 * @param props.t - the browser root's locale seat.
 * @returns the session row.
 */
export function SessionNodeItem({
  node, currentId, now, onOpen, onRenameRequest, renderSlot, renderFactorySlot, useContextMenuOpener,
  useContextMenu, onReveal, drag, home, useSessionAccess, t,
}: {
  useContextMenu: WorkspaceBrowserProps['useContextMenu']
  renderFactorySlot: WorkspaceBrowserProps['renderFactorySlot']
  useContextMenuOpener: WorkspaceBrowserProps['useContextMenuOpener']
  node: SessionNode
  currentId: string | undefined
  now: number
  onOpen: (id: SessionNode['id']) => void
  /** Open the rename dialog from a title double-click (id + current title); see the function JSDoc for the press precondition. */
  onRenameRequest: (id: SessionNode['id'], currentTitle: string) => void
  /** Scroll this row into view after search navigation, then acknowledge it; the row passes itself back. */
  onReveal?: ((node: SessionNode) => void) | undefined
  /** Present on reorderable-list rows so every row can remain a drop target. */
  drag?: RowDragProps | undefined
  /** Host account home; POSIX home-rooted hover paths display as `~`. */
  home?: string | undefined
  t: RowTranslate
} & Pick<WorkspaceBrowserProps, 'useSessionAccess'> & PropsRenderSlots<
  | 'sidebar.workspaces.session.row.action'
  | 'sidebar.session.row.trailing'
  | 'sidebar.session.row.leading'
  | 'sidebar.session.row.hover'
>) {
  const { getTriggerProps } = useContextMenu()
  const row = node
  const title = displayTitle(node, t)
  const selected = node.id === currentId
  const statuses = sessionStatuses(node, t)
  const primaryStatus = statuses[0]
  const showStatus = primaryStatus.state !== 'idle'
  // Archived rows hold their in-place grayed slot, so manual reorder cannot
  // move them. Pinned rows drag within the pinned block: the browser gates
  // their drop targets to fellow pinned rows.
  const renamable = useSessionAccess(node.id, 'session/rename')
  const reorderable = useSessionAccess(node.id, 'workspace/insertSessionBefore')
  const draggable = !row.blank && !row.archived
  const reorderDraggable = draggable && drag !== undefined && reorderable
  // The row's gesture and its button share one opener id, so the conversation
  // title's menu for the same Session leaves this row unchanged.
  const menuOpener = useId()
  const menuOpen = useContextMenuOpener(opener => opener === menuOpener)
  const dragPreview = useRowDragPreview(DRAG_PREVIEW_CLASS, DRAG_PREVIEW_PROPERTIES)
  const rowRef = useRef<HTMLDivElement>(null)
  const titleRef = useRef<HTMLSpanElement>(null)
  // A browser or desktop shell may withhold the click that activates the window, and the next
  // click then arrives with detail 2 and fires dblclick, so rename requires a
  // detail-1 press on this title since the window last lost focus.
  const renameArmed = useRef(false)
  const disarmRename = useRef(() => { renameArmed.current = false }).current
  const marquee = useHoverMarquee(titleRef, { hold: menuOpen })
  useEffect(() => {
    if (onReveal === undefined) return
    rowRef.current?.scrollIntoView({ block: 'nearest' })
    onReveal(node)
  }, [node, onReveal])
  const armRename = useCallback((e: MouseEvent<HTMLSpanElement>): void => {
    if (e.detail !== 1) return
    renameArmed.current = true
    // One shared function and options: repeated presses add one listener.
    window.addEventListener('blur', disarmRename, { once: true })
  }, [disarmRename])
  const requestRename = useCallback((e: MouseEvent<HTMLSpanElement>): void => {
    e.stopPropagation()
    if (!renameArmed.current) return
    renameArmed.current = false
    onRenameRequest(node.id, row.title)
  }, [node.id, onRenameRequest, row.title])
  const ownRow = (
    <div
      ref={rowRef}
      data-row-key={`session:${node.id}`}
      className={clsx(
        SESSION_ROW_CLASS,
        (selected || menuOpen) && ROW_SELECTED_OR_MENU_CLASS,
        drag?.marker === 'before' && DROP_BEFORE_CLASS,
        drag?.marker === 'after' && DROP_AFTER_CLASS,
      )}
      role="treeitem"
      aria-selected={selected}
      aria-description={row.archived ? t('toast.archivedNotOpenable') : undefined}
      tabIndex={0}

      onClick={() => { onOpen(node.id) }}
      {...getTriggerProps(row.blank ? undefined : { kind: 'session', value: { sessionId: node.id, displayTitle: row.title } }, { onKeyDown: (event) => {
        if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
        event.preventDefault()
        onOpen(node.id)
      } }, menuOpener)}
      onPointerEnter={marquee.onPointerEnter}
      onPointerLeave={marquee.onPointerLeave}
      draggable={draggable}
      onDragStart={!draggable
        ? undefined
        : (e) => {
          e.dataTransfer.effectAllowed = reorderDraggable ? 'copyMove' : 'copy'
          e.dataTransfer.setData(SESSION_DRAG_TYPE, node.id)
          if (reorderDraggable) {
            e.dataTransfer.setData('text/plain', node.id)
            drag.start()
          }
          dragPreview.start(e)
        }}
      onDragEnd={(e) => { if (dragPreview.clear()) drag?.end(e.dataTransfer.dropEffect === 'copy') }}
      onDragOver={drag === undefined
        ? undefined
        : (e) => {
          if (!drag.active) return
          e.preventDefault()
          e.dataTransfer.dropEffect = 'move'
          drag.hover(rowHalf(e))
        }}
      onDrop={drag === undefined
        ? undefined
        : (e) => {
          if (!drag.active) return
          e.preventDefault()
          drag.drop(rowHalf(e))
        }}
    >
      {/* Pending interaction and own or descendant activity outrank the
          unread reminder, which returns after activity stops
          and clears after the visible content is acknowledged. Archived rows keep the slot
          blank — the grayed row carries the archived look — and their live
          status stays on the hover card only. */}
      <span className={SLOT_CLASS}>
        {!row.archived && !row.blank && (showStatus
          ? <SessionStatusDots statuses={statuses} />
          : renderSlot('sidebar.session.row.leading', { sessionId: node.id }))}
      </span>
      <MarqueeText
        ref={titleRef}
        className={clsx(
          TITLE_CLASS,
          'flex-1 mr-3 ml-[var(--dsh-sidebar-label-gap)] [@media(hover:hover)]:group-hover:text-clip',
          menuOpen && '[@media(hover:hover)]:text-clip',
          row.archived && 'text-muted-foreground',
        )}
        onMouseDown={armRename}
        onDoubleClick={row.blank || !renamable ? undefined : requestRename}
      >
        {title}
      </MarqueeText>
      {/* Blank rows have no first prompt, so neither trailing details nor
          actions for existing content are available. */}
      {!row.blank && (
        <span className={clsx(
          ROW_RESTING_CLASS,
          '[@media(hover:hover)]:group-hover:hidden [html[data-input-modality="keyboard"]_&]:[@media(hover:hover)]:group-focus-within:hidden',
          menuOpen && '[@media(hover:hover)]:hidden',
        )}>
          <span
            className={clsx(TIME_CLASS, primaryStatus.trailingLabel === undefined && '[@media(hover:none)]:hidden')}
            aria-hidden={primaryStatus.trailingLabel === undefined ? undefined : true}
          >
            {primaryStatus.trailingLabel ?? timeLabel(row.updatedAt, now, t)}
          </span>
          {renderSlot('sidebar.session.row.trailing', { sessionId: node.id })}
          {row.pinned && !row.archived && <PinnedIndicator t={t} inResting />}
        </span>
      )}
      {/* The strip's clicks stay in the strip: the trigger and every
          row.action entry act without also opening the row, so an entry's
          button needs no propagation handling of its own. */}
      {!row.blank && (
        <span
          className={clsx(
            ROW_ACTIONS_CLASS,
            'ml-px [html[data-input-modality="keyboard"]_&]:[@media(hover:hover)]:group-focus-within:inline-flex',
            menuOpen && '[@media(hover:hover)]:inline-flex',
          )}
          onClick={(e) => { e.stopPropagation() }}
        >
          {renderFactorySlot('contextMenu.button', {
            target: { kind: 'session', value: { sessionId: node.id, displayTitle: row.title } },
            label: t('actions.session.aria', { name: title }),
            size: 'row',
            opener: menuOpener,
          })}
          <span className={ROW_QUICK_ACTIONS_CLASS}>
            {renderSlot('sidebar.workspaces.session.row.action', { sessionId: node.id, displayTitle: row.title })}
          </span>
        </span>
      )}
    </div>
  )
  return (
    <HoverCard
      anchor={ownRow}
      content={<SessionHoverContent
        node={node}
        cwd={row.cwd === undefined ? undefined : abbreviateHomePath(row.cwd, home)}
        now={now}
        renderSlot={renderSlot}
        t={t}
      />}
      openDelayMs={800}
      grouped
      disabled={menuOpen || drag?.active === true}
      copyText={row.blank || row.title === '' ? undefined : row.title}
      copyLabel={t('copy')}
      copiedLabel={t('hover.copied')}
    />
  )
}
