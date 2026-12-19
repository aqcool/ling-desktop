/** Strict per-session header/body content inserted into the resident conversation layout. */

import { useCallback } from 'react'
import type { PropsRenderSlots, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import clsx from 'clsx'
import {
  TooltipContent,
  TooltipTrigger,
  UiTooltip,
  UiButton,
  IconChevronLeftOutlineMedium,
  DropdownMenuItem,
} from '@deepseek-ai/dsh-client-ui-components/client'
import type { SessionListState, SessionSummary } from '@deepseek-ai/dsh-api-session-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type {
  ConversationSessionHeaderSlotProps, ConversationSessionSlotProps, ConversationViewActionEntry, ConversationViewMenuProps,
} from '../contract/slots.ts'
import { resolveActiveView } from '../view-selection.ts'
import { FIXED_VIEW_ID } from '../view-pins.ts'
import { DefaultConversationViews } from './DefaultConversationViews.tsx'

const NO_DRAG_DARWIN = '[[data-platform="darwin"]_&]:[-webkit-app-region:no-drag]'
const TITLE_ROW_CLASS = '@container col-start-2 flex min-h-[30px] items-center gap-0 ps-[max(0px,calc(var(--dsh-frame-leading-clearance,0px)-20px))]'
const TITLE_CLUSTER_CLASS = 'flex min-w-0 flex-[0_1_auto] items-center gap-2.5 overflow-clip [--title-cluster-fade:8px] -mt-1 mr-[calc(-1*var(--title-cluster-fade))] -mb-1 -ml-1 pt-1 pr-[var(--title-cluster-fade)] pb-1 pl-1 [mask-image:linear-gradient(to_left,transparent_calc(0.3*var(--title-cluster-fade)),#000_var(--title-cluster-fade))]'
const CRUMBS_CLASS = 'flex min-w-0 items-center gap-1 overflow-hidden whitespace-nowrap'
const CRUMB_SEG_CLASS = 'inline-flex min-w-0 items-center gap-1'
const CRUMB_SEP_CLASS = 'text-sm leading-5 text-muted-foreground'
const CRUMB_CLASS = 'inline-block max-w-[220px] cursor-pointer truncate rounded-md border-0 bg-transparent px-2 py-1 text-sm leading-5 text-muted-foreground'
const CRUMB_BUTTON_CLASS = `${CRUMB_CLASS} [@media(hover:hover)]:hover:bg-accent`
const CRUMB_CURRENT_CLASS = 'cursor-default font-medium text-foreground'
const HEADER_ACTIONS_CLASS = `flex flex-none items-center gap-2.5 @max-[460px]:gap-2 ${NO_DRAG_DARWIN}`
const VIEW_CONTROLS_CLASS = `ml-2 flex flex-none items-center gap-2 ${NO_DRAG_DARWIN}`
const HEADER_UTILITIES_CLASS = `ml-auto flex flex-none items-center gap-2 pl-2 ${NO_DRAG_DARWIN}`
const HEADER_CORNER_CLASS = `ml-2 -mr-4 flex flex-none items-center gap-2 empty:hidden ${NO_DRAG_DARWIN}`

/** Full props composed from the strict session body contract. */
export type ConversationSessionProps = ConversationSessionSlotProps

/** Full props composed from the strict session header contract. */
export type ConversationSessionHeaderProps = ConversationSessionHeaderSlotProps

type MenuContentProps = PropsRuntime<'contextMenu.content'> & PropsRenderSlots<'conversation.session.header.viewMenu'>

/** Render the picker only while the session that opened the menu is current. */
export function ConversationMenuContent({ target, dismiss, renderSlot, SessionProvider }: MenuContentProps) {
  if (target.kind !== 'sessionHeader') return null
  return <SessionProvider>
    {renderSlot('conversation.session.header.viewMenu', { targetSession: target.value.sessionId, dismiss })}
  </SessionProvider>
}

/** Let view plugins supply their rows, with a built-in fallback when customization is disabled. */
export function ConversationViewMenu({
  sessionId, targetSession, dismiss, useConversationViews, useStore, useEntryPins, useEntryActions,
  renderSlot, selectView, setPinned,
}: ConversationViewMenuProps) {
  const views = useConversationViews(value => value)
  const selected = useStore(s => s.view)
  const unpinned = useEntryPins(ids => ids)
  const hasActions = useEntryActions(value => value)
  if (sessionId !== targetSession) return null
  const active = resolveActiveView(views, selected)
  const entries = views.filter(view => view.id !== FIXED_VIEW_ID).map(view => ({
    id: view.id, label: view.label, pinned: !unpinned.includes(view.id), active: view.id === active?.id,
  }))
  if (hasActions) return renderSlot('conversation.session.header.views.actions', {
    entries, onOpen: selectView, onPinnedChange: setPinned, onDismiss: dismiss,
  })
  return entries.map(entry => <ViewMenuItem key={entry.id} entry={entry} dismiss={dismiss} selectView={selectView} />)
}

function ViewMenuItem({ entry, dismiss, selectView }: Pick<ConversationViewMenuProps, 'dismiss' | 'selectView'> & {
  entry: ConversationViewActionEntry
}) {
  const open = useCallback(() => { dismiss(); selectView(entry.id) }, [dismiss, selectView, entry.id])
  return <DropdownMenuItem aria-current={entry.active === true ? 'page' : undefined} onSelect={open}>{entry.label}</DropdownMenuItem>
}

interface Breadcrumb {
  readonly id: SessionId
  readonly displayTitle: string
  readonly subagent: boolean
}

function deriveAncestry(list: SessionListState, id: SessionId): readonly Breadcrumb[] {
  const chain: Breadcrumb[] = []
  const seen = new Set<SessionId>()
  let cursor: SessionId | undefined = id
  while (cursor !== undefined) {
    if (seen.has(cursor)) break
    seen.add(cursor)
    const summary: SessionSummary | undefined = list.byId[cursor]
    if (summary === undefined) break
    chain.unshift({
      id: summary.id,
      displayTitle: summary.displayTitle,
      subagent: summary.origin === 'subagent',
    })
    // Subagents and side conversations are not listed in the sidebar; their crumbs lead back to a listed ancestor.
    if (summary.origin !== 'subagent' && summary.origin !== 'side') break
    cursor = summary.parentId
  }
  return chain
}

function equalBreadcrumbs(left: readonly Breadcrumb[], right: readonly Breadcrumb[]): boolean {
  return left.length === right.length
    && left.every((item, index) => {
      const other = right.at(index)
      return other !== undefined && item.id === other.id && item.displayTitle === other.displayTitle
    })
}

/**
 * Renders Session header chrome above the resident conversation scrollport.
 * @param props - Strict Session store, view ledger, navigation, render, and locale shares.
 * @returns Session navigation controls, with title and actions after conversation starts.
 */
export function ConversationSessionHeader({
  sessionId, hideChrome, useSessions, useConversationViews, useStore,
  renderSlot, renderFactorySlot, open, useContextMenu, selectView, t,
}: ConversationSessionHeaderProps) {
  const { getTriggerProps } = useContextMenu()
  const views = useConversationViews(value => value)
  const selectedId = useStore(s => s.view)
  const active = resolveActiveView(views, selectedId)
  const ancestry = useSessions(s => deriveAncestry(s, sessionId), equalBreadcrumbs)
  const backToChat = useCallback(() => { selectView(FIXED_VIEW_ID) }, [selectView])
  const showBack = active && active.id !== FIXED_VIEW_ID && views.some(view => view.id === FIXED_VIEW_ID)
  return (
    <div className={TITLE_ROW_CLASS}>
      {!hideChrome && (
        <>
          <div className={TITLE_CLUSTER_CLASS}>
            <nav className={CRUMBS_CLASS} aria-label={t('session.hierarchy')}>
              {ancestry.map((summary, index) => {
                const last = index === ancestry.length - 1
                // The current crumb has no navigation, so it is plain text
                // rather than a disabled button: on darwin desktop a button
                // would subtract itself from the header's drag row (ui-web
                // tailwind.css) and leave the title inert for dragging too.
                const buttonHandlers = { onClick: () => { open(summary.id) } }
                const title = last
                  ? (
                    <span className={clsx(CRUMB_CLASS, CRUMB_CURRENT_CLASS)}>
                      {summary.displayTitle}
                    </span>
                  )
                  : (
                    <UiButton variant="ghost" size="sm"
                      type="button"
                      className={CRUMB_BUTTON_CLASS}
                      {...buttonHandlers}
                    >
                      {summary.displayTitle}
                    </UiButton>
                  )
                const lineage = last || summary.subagent
                const lineageOwner = {
                  lineageSessionId: summary.id,
                  displayTitle: summary.displayTitle,
                  ...last ? {} : { openTitle: () => { open(summary.id) } },
                }
                return (
                  <span key={summary.id} className={CRUMB_SEG_CLASS} {...getTriggerProps({ kind: 'session', value: { sessionId: summary.id, displayTitle: summary.displayTitle } })}>
                    {index > 0 && <span className={CRUMB_SEP_CLASS}>/</span>}
                    {lineage
                      ? summary.subagent
                        ? renderSlot(
                          'conversation.session.header.lineage',
                          lineageOwner,
                          { fallback: title },
                        )
                        : (
                          <>
                            {title}
                            {renderSlot(
                              'conversation.session.header.lineage',
                              lineageOwner,
                              { fallback: null },
                            )}
                          </>
                        )
                      : title}
                  </span>
                )
              })}
              {ancestry.length === 0 && <span className={CRUMB_CURRENT_CLASS}>{sessionId}</span>}
            </nav>
            <div className={HEADER_ACTIONS_CLASS}>
              {renderSlot('conversation.session.header.actions', {})}
            </div>
          </div>
          <div className={VIEW_CONTROLS_CLASS}>
            {showBack && (
              <UiTooltip>
                <TooltipTrigger asChild>
                  <UiButton type="button" variant="ghost" size="icon-sm" aria-label={t('header.backToChat')}
                    onClick={backToChat}><IconChevronLeftOutlineMedium size={16} /></UiButton>
                </TooltipTrigger>
                <TooltipContent portal>{t('header.backToChat')}</TooltipContent>
              </UiTooltip>
            )}
            {renderFactorySlot('contextMenu.button', {
              target: { kind: 'sessionHeader', value: { sessionId } },
              label: t('header.more'), size: 'sm',
            })}
          </div>
          <div className={HEADER_UTILITIES_CLASS}>
            {renderSlot('conversation.session.header.utilities', {})}
          </div>
        </>
      )}
      <div className={clsx(HEADER_CORNER_CLASS, hideChrome && 'ml-auto')} data-conversation-header-corner="">
        {renderSlot('conversation.session.header.controls', {})}
        {renderSlot('conversation.session.header.corner', {})}
      </div>
    </div>
  )
}

/**
 * Renders the active Session view inside the resident scrollport and keeps
 * the input draft mirrored while blank Hero chrome is visible.
 * @param props - Strict Session input/store, view ledger, and render shares.
 * @returns the active view area, or null while the Session remains blank.
 */
export function ConversationSession(props: ConversationSessionProps) {
  return <DefaultConversationViews {...props} />
}
