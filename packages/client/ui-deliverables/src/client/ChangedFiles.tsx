/** Turn changes use a compact single-file card or a header with a folded file list. */
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { resolveWorkspacePath } from '@deepseek-ai/dsh-util-workspace-path'
import { UiButton, useCodeDisplay, FileTypeIcon, HoverCard, IconChevronDownOutlineRegular, IconChevronUpOutlineRegular } from '@deepseek-ai/dsh-client-ui-components/client'
import type { InjectFace, PropsLocale, SessionStandardProps } from '@deepseek-ai/dsh-client-ui-slots/client'
import { changesDiffUrl, type ChangesSummary } from '../changes.ts'
import type { DeliverablesInjected } from './Deliverables.tsx'
import { DIFF_HEADER_CLASS, DIFF_ROOT_CLASS, FileDiff } from './FileDiff.tsx'
import { basename } from './turn-deliverables.ts'
import type { NS } from './locales.ts'

type PreviewProps = Pick<InjectFace<DeliverablesInjected>, 'useChangesDiff' | 'loadChangesDiff'>
  & Pick<SessionStandardProps, 'sessionId'>

/** Rows shown before the fold; the design's summary height for a closing message. */
const COLLAPSED_ROWS = 4

const GROUPED = new Intl.NumberFormat('en-US')

/** Added and deleted line counts in the card's colors. */
function Counts({ added, deleted, t }: { added: number; deleted: number } & PropsLocale<typeof NS>) {
  return <>
    <span className="text-green-500">{t('changes.added', { count: GROUPED.format(added) })}</span>
    <span className="text-destructive">{t('changes.deleted', { count: GROUPED.format(deleted) })}</span>
  </>
}

/**
 * Render one turn's changed files. The header opens the turn's review in the
 * right Sidebar on its first file. A single file uses only the header; it and
 * multi-file rows preview their comparison after a 500ms hover.
 * @param props - the recorded summary, the review opener, and localized copy.
 * @returns the card.
 */
export function ChangedFiles({ changes, openReview, t, sessionId, useChangesDiff, loadChangesDiff }: {
  /** The served summary with the sequence of the event that announced it; paths resolve against its `cwd`. */
  changes: Pick<ChangesSummary, 'cwd' | 'files' | 'total' | 'added' | 'deleted'> & { seq: number }
  /** Open the turn's review on the file at an original summary index. */
  openReview: (index: number) => void
} & PropsLocale<typeof NS> & PreviewProps) {
  const cardRef = useRef<HTMLDivElement>(null)
  const pathDescriptionId = useId()
  const [expanded, setExpanded] = useState(false)
  const singleFile = changes.total === 1 ? changes.files[0] : undefined
  const foldable = changes.files.length > COLLAPSED_ROWS
  const rows = foldable && !expanded ? changes.files.slice(0, COLLAPSED_ROWS) : changes.files
  const handleOpenReviewClick = useCallback(() => { openReview(0) }, [openReview])
  const header = <UiButton variant="ghost" size="sm" type="button" className="group/header m-0 flex h-[60px] w-full min-w-0 items-center justify-start gap-2.5 rounded-none px-2.5 py-2 text-left transition-[background-color] duration-120 ease-in-out disabled:cursor-progress"
    aria-label={singleFile === undefined ? t('changes.openReview') : t('changes.viewDiff', { name: singleFile.display })}
    aria-describedby={singleFile === undefined ? undefined : pathDescriptionId}
    onClick={handleOpenReviewClick}>
    <span className="box-border grid size-10 flex-none place-items-center rounded-lg border border-solid border-border bg-card">
      {singleFile === undefined ? <FileTypeIcon kind="code" size={20} /> : <FileTypeIcon path={singleFile.path} size={20} />}
    </span>
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="truncate text-sm leading-5 font-medium">{singleFile === undefined
        ? t('changes.title', { count: String(changes.total) })
        : t('changes.singleTitle', { name: basename(singleFile.path) })}</span>
      <span className="inline-flex text-xs leading-4 text-muted-foreground data-[error=true]:text-destructive">
        <span className="inline-flex gap-1.5 font-[family-name:var(--font-mono)] group-focus-visible/header:hidden [@media(hover:hover)]:group-hover/header:hidden">{singleFile?.binary === true ? t('changes.binary')
          : singleFile?.oversized === true ? t('changes.oversized')
            : <Counts t={t} added={changes.added} deleted={changes.deleted} />}</span>
        <span className="hidden group-focus-visible/header:inline [@media(hover:hover)]:group-hover/header:inline">{t('presented.preview')}</span>
      </span>
    </span>
  </UiButton>
  const buttonHandlers = { onClick: () => { setExpanded(value => !value) } }
  return <div ref={cardRef} className="mt-1 flex min-w-0 flex-col overflow-hidden rounded-lg border border-solid border-border bg-background text-foreground [--changes-fill:var(--card)] [--changes-hover:var(--accent)] data-[single=true]:border-border" data-changed-files data-single={singleFile !== undefined || undefined}>
    {singleFile === undefined ? header : <>
      <HoverCard variant="preview" widthAnchorRef={cardRef} openDelayMs={500} anchor={header}
        content={<ChangedFilePreview sessionId={sessionId} seq={changes.seq} index={0}
          display={resolveWorkspacePath(changes.cwd, singleFile.path)} useChangesDiff={useChangesDiff}
          loadChangesDiff={loadChangesDiff} t={t} />} />
      <span id={pathDescriptionId} hidden>{resolveWorkspacePath(changes.cwd, singleFile.path)}</span>
    </>}
    {singleFile === undefined && <ul className="m-0 list-none border-t border-solid border-border p-0">
      {rows.map((file, index) => {
        const viewDiffHandlers = { onClick: () => { openReview(index) } }
        return (
          <li key={file.display}>
            <HoverCard variant="preview" widthAnchorRef={cardRef} openDelayMs={500}
              content={<ChangedFilePreview sessionId={sessionId} seq={changes.seq} index={index}
                display={resolveWorkspacePath(changes.cwd, file.path)}
                useChangesDiff={useChangesDiff} loadChangesDiff={loadChangesDiff} t={t} />}
              anchor={<UiButton variant="ghost" size="sm" type="button" className="m-0 flex h-auto min-h-8 w-full min-w-0 items-center justify-between gap-2.5 rounded-none py-[7px] pr-[18px] pl-3.5 text-left font-normal leading-4.5 disabled:cursor-progress [@media(pointer:coarse)]:min-h-11"
                aria-label={t('changes.viewDiff', { name: file.display })}
                aria-describedby={`${pathDescriptionId}-${index}`}
                {...viewDiffHandlers}>
                <span className="min-w-0 truncate font-[family-name:var(--font-sans)] text-xs">{file.display}</span>
                <span className="inline-flex flex-none gap-1.5 whitespace-nowrap text-muted-foreground data-[error=true]:text-destructive">
                  {file.binary === true ? t('changes.binary')
                    : file.oversized === true ? t('changes.oversized')
                      : <Counts t={t} added={file.added} deleted={file.deleted} />}
                </span>
              </UiButton>} />
            <span id={`${pathDescriptionId}-${index}`} hidden>{resolveWorkspacePath(changes.cwd, file.path)}</span>
          </li>
        )
      })}
    </ul>}
    {foldable && <UiButton variant="ghost" size="sm" type="button" className="m-0 inline-flex h-auto w-full items-center justify-start gap-1 rounded-none py-2.5 pr-[18px] pl-3.5 text-left font-normal leading-4.5 [&_svg]:size-3.5 [&_svg]:flex-none [@media(pointer:coarse)]:min-h-11"
      aria-expanded={expanded}
      aria-label={t(expanded ? 'changes.collapseAria' : 'changes.expandAria', { count: String(changes.files.length) })}
      {...buttonHandlers}>
      <span>{t(expanded ? 'changes.collapse' : 'changes.all', { count: String(changes.files.length) })}</span>
      {expanded ? <IconChevronUpOutlineRegular /> : <IconChevronDownOutlineRegular />}
    </UiButton>}
  </div>
}

/** Mounted only while its hover card is open, so passing over a row does not read a comparison. */
function ChangedFilePreview({ sessionId, seq, index, display, useChangesDiff, loadChangesDiff, t }: PreviewProps & {
  seq: number
  index: number
  display: string
} & PropsLocale<typeof NS>) {
  const displayOptions = useCodeDisplay()
  const state = useChangesDiff(value => value[changesDiffUrl(sessionId, seq, index)])
  useEffect(() => {
    if (state === undefined) void loadChangesDiff(sessionId, seq, index)
  }, [state, sessionId, seq, index, loadChangesDiff])
  const retry = useCallback((): void => { void loadChangesDiff(sessionId, seq, index) }, [loadChangesDiff, sessionId, seq, index])
  return <div className={`${DIFF_ROOT_CLASS} max-h-full overflow-hidden [&_[data-diff-note='metadata']]:hidden [&_[data-diff-hunk-header]]:hidden`} data-changes-hover-preview>
    <div className={DIFF_HEADER_CLASS}><span className="min-w-0 flex-1 overflow-x-auto overflow-y-hidden font-[family-name:var(--font-mono)] text-xs leading-5 whitespace-nowrap text-muted-foreground" data-changes-preview-path>{display}</span></div>
    <FileDiff state={state} split={false} wrap={displayOptions.wrap ?? false} t={t} retry={retry} />
  </div>
}
