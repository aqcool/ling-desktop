/**
 * The review tab: one turn's changed files behind a file selector, with the
 * selected file's turn-start and turn-end comparison drawn unified or side by
 * side, wrapped or scrolling, and controls to open the file itself.
 */
import { selectSessionDirectory } from '@deepseek-ai/dsh-api-session-controller/client/directories'
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import {
  TooltipContent, TooltipTrigger, UiTooltip, MenuNavigation, DropdownMenu, UiButton, IconChevronDownOutlineRegular,
  IconCompareSplitOutlineRegular, IconInspectOutlineRegular, useCodeDisplay, IconNowrapFillRegular, IconWrapFillRegular,
  PathLabel, DropdownMenuContent, DropdownMenuTrigger } from '@deepseek-ai/dsh-client-ui-components/client'
import type { InjectFace, PropsLocale, PropsRenderSlots, PropsRuntime, PropsStore } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import { fileAddressFor, resolveWorkspacePath } from '@deepseek-ai/dsh-util-workspace-path'
import type { WorkspaceChangedFile } from '@deepseek-ai/dsh-workspace-changes/types'
import { changedFileUrl, changesDiffUrl, changesSummaryUrl, parseChangesReviewAddress } from '../changes.ts'
import type { ChangesDiffStore } from './changes-diff.ts'
import type { ChangesSummaryStore } from './changes-summary.ts'
import type { PresentedOpenController } from './present-open.ts'
import type { ChangesReviewParams } from './review-definition.ts'
import type { createReviewStore } from './review-store.ts'
import type { NS } from './locales.ts'
import { DIFF_HEADER_CLASS, DIFF_ROOT_CLASS, DIFF_STATUS_CLASS, FileDiff } from './FileDiff.tsx'

const TOOL_BUTTON_CLASS = 'group/tool size-7 shrink-0 p-0 disabled:cursor-progress data-[error]:text-destructive'

const GROUPED = new Intl.NumberFormat('en-US')

/** Summary and comparison reads, desktop metadata, and the native open supplied by the plugin. */
export interface ReviewInjected {
  hooks: {
    changesSummary: ObservableSnapshot<ReturnType<ChangesSummaryStore['state']['getSnapshot']>>
    changesDiff: ObservableSnapshot<ReturnType<ChangesDiffStore['state']['getSnapshot']>>
    presentedOpen: ObservableSnapshot<ReturnType<PresentedOpenController['state']['getSnapshot']>>
    presentedHost: ObservableSnapshot<ReturnType<PresentedOpenController['host']['getSnapshot']>>
  }
  loadChangesSummary: ChangesSummaryStore['load']
  loadChangesDiff: ChangesDiffStore['load']
  reloadPresentedHost: PresentedOpenController['loadHost']
  openChanged: PresentedOpenController['openChanged']
}

/** The body's composed props: the tab it draws, its store, its injected face, and its copy. */
export type ReviewTabProps = PropsRuntime<'sidebar.right.pane.tab'> & PropsStore<ReturnType<typeof createReviewStore>>
  & InjectFace<ReviewInjected> & PropsLocale<typeof NS> & PropsRenderSlots<'deliverables.review.file.actions'>

/** The file index a navigation names, when it names one. */
function navigatedIndex(params: unknown): number | undefined {
  const index = (params as ChangesReviewParams | undefined)?.index
  return typeof index === 'number' && Number.isSafeInteger(index) && index >= 0 ? index : undefined
}

/** Added and deleted line counts in the card's colors. */
function Counts({ file, t }: { file: WorkspaceChangedFile } & PropsLocale<typeof NS>): ReactNode {
  if (file.binary === true) return <span className="text-muted-foreground">{t('changes.binary')}</span>
  if (file.oversized === true) return <span className="text-muted-foreground">{t('changes.oversized')}</span>
  return <>
    <span className="text-green-500">{t('changes.added', { count: GROUPED.format(file.added) })}</span>
    <span className="text-destructive">{t('changes.deleted', { count: GROUPED.format(file.deleted) })}</span>
  </>
}

/**
 * The review type's body, registered under `sidebar.right.pane.tab` as `changes-review`.
 * @param props - composed slot props.
 * @returns the selected file's comparison behind the file selector, or the state that stands in for it.
 */
export function ReviewTab({
  useTabInfo, sessionId, useSessions, useStore, actions, useChangesSummary, useChangesDiff, usePresentedOpen, usePresentedHost,
  loadChangesSummary, loadChangesDiff, reloadPresentedHost, openChanged, t, renderSlot,
}: ReviewTabProps): ReactNode {
  const { tab } = useTabInfo()
  const { navigation, signal } = tab
  const coordinates = useMemo(() => parseChangesReviewAddress(tab.contentId), [tab.contentId])
  if (coordinates === undefined) throw new Error(`ui-deliverables: not a review address "${tab.contentId}"`)
  const { seq } = coordinates
  const cwd = useSessions(sessions => selectSessionDirectory(sessions, sessionId))
  const summary = useChangesSummary(value => value[changesSummaryUrl(sessionId, seq)])
  const state = useStore(store => store.byTab[tab.id])
  const host = usePresentedHost(value => value)
  // Every navigation to this tab applies its file index once; the first one seeds the tab's choices.
  useEffect(() => {
    if (state?.navigated === navigation.revision) return
    actions.navigated(tab.id, navigation.revision, navigatedIndex(navigation.params) ?? state?.index ?? 0)
  }, [state, navigation.revision, navigation.params, actions, tab.id])
  useEffect(() => {
    const forget = (): void => { actions.forget(tab.id) }
    signal.addEventListener('abort', forget, { once: true })
    return () => { signal.removeEventListener('abort', forget) }
  }, [signal, actions, tab.id])
  useEffect(() => {
    if (summary === undefined) void loadChangesSummary(sessionId, seq)
  }, [summary, sessionId, seq, loadChangesSummary])
  useEffect(() => {
    if (host === null) void reloadPresentedHost()
  }, [host, reloadPresentedHost])
  const files = typeof summary === 'object' ? summary.files : []
  // Listed paths are relative to the directory the turn started in, which the Session may have left since.
  const turnCwd = typeof summary === 'object' ? summary.cwd : undefined
  // A navigated index the summary does not list falls back to the first file.
  const index = state !== undefined && files[state.index] !== undefined ? state.index : 0
  const file = files[index]
  const diffState = useChangesDiff(value => file === undefined ? undefined : value[changesDiffUrl(sessionId, seq, index)])
  useEffect(() => {
    if (file !== undefined && diffState === undefined) void loadChangesDiff(sessionId, seq, index)
  }, [file, diffState, sessionId, seq, index, loadChangesDiff])
  const phase = usePresentedOpen(value => file === undefined ? undefined : value[changedFileUrl(sessionId, seq, index)])
  const [menuOpen, setMenuOpen] = useState(false)
  const split = state?.split === true
  const display = useCodeDisplay()
  const wrap = state?.wrap ?? display.wrap ?? false
  const native = host !== null && host !== 'error' && host.available && phase !== 'nativeUnavailable'
  const summaryState = summary === undefined || summary === 'loading' ? 'loading' : summary === 'missing' ? 'missing' : 'ready'
  const closeMenu = useCallback((): void => { setMenuOpen(false) }, [])
  const selectFile = useCallback((id: string): void => {
    actions.selected(tab.id, Number(id))
    setMenuOpen(false)
  }, [actions, tab.id])
  const retryDiff = useCallback((): void => { void loadChangesDiff(sessionId, seq, index) }, [loadChangesDiff, sessionId, seq, index])
  const selectFileHandlers = { onClick: () => { setMenuOpen(value => !value) } }
  const splitAriaHandlers = { onClick: () => { actions.toggledSplit(tab.id) } }
  const wrapAriaHandlers = { onClick: () => { actions.toggledWrap(tab.id, wrap) } }
  const openFileAriaHandlers = {
    onClick: () => {
      if (file !== undefined) tab.actions.openResource(fileAddressFor(sessionId, cwd, resolveWorkspacePath(turnCwd, file.path)))
    },
  }
  return (
    <div className={`${DIFF_ROOT_CLASS} h-full`} data-changes-review data-review-state={summaryState}>
      <div className={DIFF_HEADER_CLASS}>
        {file === undefined
          ? <span className="min-w-0 flex-1 truncate text-xs">{t('review.title', { turn: String(coordinates.turn) })}</span>
          : <DropdownMenu open={menuOpen} modal={false}>
            <MenuNavigation className="min-w-0 flex-[0_1_auto]" open={menuOpen} autoFocus portal align="start" dense onClose={closeMenu}
              anchor={<UiButton variant="outline" size="sm" type="button" className="h-7 min-w-0 max-w-full font-normal" aria-haspopup="menu" aria-expanded={menuOpen}
                aria-label={t('review.selectFile')} title={file.display} data-review-file={file.path}
                {...selectFileHandlers}>
                <PathLabel path={file.display} />
                <IconChevronDownOutlineRegular size={12} />
              </UiButton>}
              items={files.map((entry, at) => ({ id: String(at), label: <span className="flex min-w-0 items-center justify-between gap-3">
                <span className="min-w-0 truncate leading-5">{entry.display}</span>
                <span className="inline-flex flex-none items-center gap-1.5 font-[family-name:var(--font-mono)] text-xs leading-5 text-muted-foreground"><Counts file={entry} t={t} /></span>
              </span> }))}
              selectedId={String(index)}
              onSelect={selectFile} >
              {({ anchor, anchorProps, triggerProps, content }) => (
                <span {...anchorProps}>
                  {anchor}
                  {triggerProps !== undefined && <DropdownMenuTrigger asChild><span {...triggerProps} /></DropdownMenuTrigger>}
                  {content !== undefined && <DropdownMenuContent {...content} />}
                </span>
              )}
            </MenuNavigation>
          </DropdownMenu>}
        {file !== undefined && <span className="mr-auto inline-flex min-w-0 flex-none items-center gap-1.5 font-[family-name:var(--font-mono)] text-xs leading-5 text-muted-foreground"><Counts file={file} t={t} /></span>}
        <span className="ml-auto inline-flex flex-none items-center gap-0.5">
          <UiTooltip delayMs={500}>
            <TooltipTrigger asChild>
              <UiButton variant="ghost" size="icon-sm" type="button" className={TOOL_BUTTON_CLASS} aria-pressed={split} aria-label={t('review.splitAria')} data-review-tool="split"
                {...splitAriaHandlers}>
                <IconCompareSplitOutlineRegular className="group-aria-pressed/tool:rotate-90" />
              </UiButton>
            </TooltipTrigger>
            <TooltipContent side="bottom" portal={false}>{t(split ? 'review.unified' : 'review.split')}</TooltipContent>
          </UiTooltip>
          <UiTooltip delayMs={500}>
            <TooltipTrigger asChild>
              <UiButton variant="ghost" size="icon-sm" type="button" className={TOOL_BUTTON_CLASS} aria-pressed={wrap} aria-label={t('review.wrapAria')} data-review-tool="wrap"
                {...wrapAriaHandlers}>
                {wrap ? <IconNowrapFillRegular /> : <IconWrapFillRegular />}
              </UiButton>
            </TooltipTrigger>
            <TooltipContent side="bottom" portal={false}>{t(wrap ? 'review.nowrap' : 'review.wrap')}</TooltipContent>
          </UiTooltip>
          {file !== undefined && <UiTooltip delayMs={500}>
            <TooltipTrigger asChild>
              <UiButton variant="ghost" size="icon-sm" type="button" className={TOOL_BUTTON_CLASS} aria-label={t('review.openFileAria', { name: file.display })} data-review-tool="open-file"
                {...openFileAriaHandlers}>
                <IconInspectOutlineRegular />
              </UiButton>
            </TooltipTrigger>
            <TooltipContent side="bottom" portal={false}>{t('review.openFile')}</TooltipContent>
          </UiTooltip>}
          {file !== undefined && renderSlot('deliverables.review.file.actions', {
            actionUrl: changedFileUrl(sessionId, seq, index), available: native,
            pending: phase === 'opening' || phase === 'revealing',
            onAction: (action, application) => openChanged(sessionId, seq, index, action, application),
          })}
        </span>
      </div>
      {summaryState === 'loading' && <p className={DIFF_STATUS_CLASS} role="status">{t('diff.loading')}</p>}
      {summaryState === 'missing' && <p className={DIFF_STATUS_CLASS}>{t('diff.missing')}</p>}
      {file !== undefined && <FileDiff state={diffState} split={split} wrap={wrap} t={t}
        retry={retryDiff} />}
    </div>
  )
}
