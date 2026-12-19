/** Shared file comparison for the turn-tail hover preview and Sidebar review. */
import { useMemo, useRef } from 'react'
import type { ReactNode, UIEvent } from 'react'
import { UiButton, languageForPath, useCodeHighlighter } from '@deepseek-ai/dsh-client-ui-components/client'
import type { CodeHighlighter, HighlightSpan } from '@deepseek-ai/dsh-client-ui-components/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { WorkspaceDiffHunk } from '@deepseek-ai/dsh-workspace-changes/types'
import type { ChangesDiff } from '../changes.ts'
import type { ChangesDiffState } from './changes-diff.ts'
import type { NS } from './locales.ts'

/** Shared outer container classes for diff previews and review tabs. */
export const DIFF_ROOT_CLASS = 'box-border flex min-h-0 w-full flex-col text-foreground [--diff-empty-fill:color-mix(in_srgb,var(--accent)_50%,transparent)]'

/** Shared header bar classes for diff previews and review tabs. */
export const DIFF_HEADER_CLASS = 'flex h-9 flex-none items-center gap-1 border-b border-border px-2.5'

/** Shared status message classes for diff loading, missing, and error states. */
export const DIFF_STATUS_CLASS = 'm-0 flex items-center gap-3 p-4 text-sm text-muted-foreground'

const HUNK_CLASS = 'mb-2'
const HUNK_HEADER_CLASS = 'px-4 py-1 whitespace-pre text-muted-foreground'
const NUMBER_BASE_CLASS = "pr-2 text-right select-none [body[data-code-display^='plain']_&]:invisible [body[data-code-display^='plain']_&]:p-0"
const EMPTY_CLASS = 'bg-[var(--diff-empty-fill)]'

const KIND_CLASS: Record<DiffRow['kind'], string> = {
  add: '[--diff-gutter-fill:color-mix(in_oklab,_var(--color-green-500)_10%,_transparent)] [--diff-marker:var(--color-green-500)] bg-[color-mix(in_oklab,_var(--color-green-500)_10%,_transparent)]',
  del: '[--diff-gutter-fill:color-mix(in_oklab,_var(--destructive)_10%,_transparent)] [--diff-marker:var(--destructive)] bg-[color-mix(in_oklab,_var(--destructive)_10%,_transparent)]',
  context: '',
}

function numberClass(kind: DiffRow['kind'] | undefined): string {
  if (kind === 'add' || kind === 'del') {
    return `${NUMBER_BASE_CLASS} bg-[var(--diff-gutter-fill)] text-[var(--diff-marker)] first:shadow-[inset_3px_0_0_var(--diff-marker)]`
  }
  return `${NUMBER_BASE_CLASS} text-muted-foreground`
}

function signClass(kind: DiffRow['kind']): string {
  return kind === 'add' || kind === 'del' ? 'text-center select-none text-[var(--diff-marker)]' : 'text-center select-none'
}

/** Maximum rendered lines per comparison. */
export const MAX_RENDERED_LINES = 5000

/** One drawn line of a hunk with its line numbers on each side. */
export interface DiffRow {
  kind: 'add' | 'del' | 'context'
  old: number | undefined
  new: number | undefined
  text: string
}

/** One side-by-side row: the old side, the new side, or both. */
export interface SplitRow {
  left?: { no: number; text: string; kind: 'del' | 'context' }
  right?: { no: number; text: string; kind: 'add' | 'context' }
}

interface HunkHighlights {
  old: ReadonlyMap<number, readonly HighlightSpan[]> | undefined
  new: ReadonlyMap<number, readonly HighlightSpan[]> | undefined
}

function highlightedSide(rows: readonly DiffRow[], side: 'old' | 'new', highlighter: CodeHighlighter): HunkHighlights['old'] {
  const source = rows.flatMap((row) => {
    const no = row[side]
    return no === undefined ? [] : [{ no, text: row.text }]
  })
  if (source.length === 0) return new Map()
  const highlighted = highlighter(source.map(line => line.text).join('\n'))
  if (highlighted === undefined) return undefined
  return new Map(source.map((line, index) => {
    // Shiki omits one terminal empty token row; retain an aligned empty run for that source line.
    return [line.no, highlighted[index] ?? []]
  }))
}

function hunkHighlights(hunk: WorkspaceDiffHunk, highlighter: CodeHighlighter): HunkHighlights {
  const rows = hunkRows(hunk)
  return { old: highlightedSide(rows, 'old', highlighter), new: highlightedSide(rows, 'new', highlighter) }
}

function DiffText({ text, spans, muted, wrap }: {
  text: string
  spans: readonly HighlightSpan[] | undefined
  muted?: boolean
  wrap?: boolean
}): ReactNode {
  return <span className={`pr-4${muted ? ' text-muted-foreground' : ''}${wrap ? ' wrap-anywhere' : ''}`} data-diff-code={spans === undefined ? undefined : ''}>
    {spans === undefined ? text : spans.map((span, index) => <span key={index} style={span.style}>{span.text}</span>)}
  </span>
}

/**
 * Number a hunk's lines: context lines count on both sides, deletions on the
 * old side, additions on the new side.
 * @param hunk - a served hunk.
 * @returns the rows in order.
 */
export function hunkRows(hunk: WorkspaceDiffHunk): DiffRow[] {
  let oldNo = hunk.oldStart
  let newNo = hunk.newStart
  return hunk.lines.map((line) => {
    const text = line.slice(1)
    switch (line[0]) {
      case '+': return { kind: 'add', old: undefined, new: newNo++, text }
      case '-': return { kind: 'del', old: oldNo++, new: undefined, text }
      default: return { kind: 'context', old: oldNo++, new: newNo++, text }
    }
  })
}

/**
 * Pair a hunk's lines for the side-by-side view: each run of deletions is
 * aligned with the run of additions that follows it, row by row, and context
 * lines sit on both sides.
 * @param hunk - a served hunk.
 * @returns the rows in order.
 */
export function splitRows(hunk: WorkspaceDiffHunk): SplitRow[] {
  const rows: SplitRow[] = []
  let dels: NonNullable<SplitRow['left']>[] = []
  let adds: NonNullable<SplitRow['right']>[] = []
  const flush = (): void => {
    for (let at = 0; at < Math.max(dels.length, adds.length); at += 1) {
      const left = dels[at]
      const right = adds[at]
      rows.push({ ...left === undefined ? {} : { left }, ...right === undefined ? {} : { right } })
    }
    dels = []
    adds = []
  }
  for (const row of hunkRows(hunk)) {
    if (row.kind === 'del') dels.push({ no: row.old as number, text: row.text, kind: 'del' })
    else if (row.kind === 'add') adds.push({ no: row.new as number, text: row.text, kind: 'add' })
    else {
      flush()
      rows.push({ left: { no: row.old as number, text: row.text, kind: 'context' }, right: { no: row.new as number, text: row.text, kind: 'context' } })
    }
  }
  flush()
  return rows
}

/**
 * The hunks to draw, cut at {@link MAX_RENDERED_LINES} lines in total.
 * @param hunks - served hunks.
 * @returns the hunks with the last one shortened as needed, and whether anything was cut.
 */
export function renderedHunks(hunks: readonly WorkspaceDiffHunk[]): { hunks: WorkspaceDiffHunk[]; truncated: boolean } {
  let budget = MAX_RENDERED_LINES
  const kept: WorkspaceDiffHunk[] = []
  for (const hunk of hunks) {
    if (budget === 0) return { hunks: kept, truncated: true }
    kept.push(hunk.lines.length <= budget ? hunk : { ...hunk, lines: hunk.lines.slice(0, budget) })
    budget -= Math.min(budget, hunk.lines.length)
  }
  return { hunks: kept, truncated: hunks.some((hunk, at) => kept[at] !== hunk) }
}

/** The one-line fact about a text comparison worth stating above its hunks, if any. */
function noteOf(diff: Extract<ChangesDiff, { kind: 'text' }>): 'diff.created' | 'diff.deleted' | 'diff.unchanged' | undefined {
  if (!diff.before) return 'diff.created'
  if (!diff.after) return 'diff.deleted'
  if (diff.hunks.length === 0) return 'diff.unchanged'
  return undefined
}

/**
 * Render a file comparison with the same states and highlighting in previews and review tabs.
 * Addition-only and deletion-only comparisons use one column without changing the requested layout.
 * @param props - comparison state, layout choices, retry action, and localized copy.
 * @returns the comparison or its loading, unavailable, or error state.
 */
export function FileDiff({ state, split, wrap, retry, t }: {
  state: ChangesDiffState | undefined
  split: boolean
  wrap: boolean
  retry: () => void
} & PropsLocale<typeof NS>): ReactNode {
  if (state === undefined || state === 'loading') return <p className={DIFF_STATUS_CLASS} role="status">{t('diff.loading')}</p>
  if (state === 'missing') return <p className={DIFF_STATUS_CLASS}>{t('diff.missing')}</p>
  if (state === 'error') {
    return <div className={DIFF_STATUS_CLASS}><span>{t('diff.error')}</span><UiButton type="button" variant="ghost" size="sm" onClick={retry}>{t('presented.retry')}</UiButton></div>
  }
  if (state.kind === 'binary') return <p className={DIFF_STATUS_CLASS}>{t('diff.binary')}</p>
  if (state.kind === 'oversized') return <p className={DIFF_STATUS_CLASS}>{t('diff.oversized')}</p>
  const hasAdditions = state.hunks.some(hunk => hunk.lines.some(line => line.startsWith('+')))
  const hasDeletions = state.hunks.some(hunk => hunk.lines.some(line => line.startsWith('-')))
  const oneSided = hasAdditions !== hasDeletions
  return <TextDiff diff={state} split={split && !oneSided} wrap={wrap} t={t} />
}

/** The kind a paired row carries: a deletion or addition on either side, otherwise context. */
function splitRowKind(row: SplitRow): DiffRow['kind'] {
  return row.left?.kind === 'del' ? 'del' : row.right?.kind === 'add' ? 'add' : 'context'
}

function hunkHeader(hunk: WorkspaceDiffHunk): string {
  return `@@ -${hunk.oldStart},${hunk.oldLines} +${hunk.newStart},${hunk.newLines} @@`
}

/**
 * The side-by-side view without wrapping: two columns that clip their long
 * lines and scroll together on both axes, so a long line on one side never
 * runs under the other and both sides show the same rows and columns of text.
 * Every line is one fixed-height row, which keeps the sides aligned.
 * The columns suppress elastic overscroll while retaining native in-range scrolling.
 */
function SplitColumns({ hunks, highlights }: { hunks: readonly WorkspaceDiffHunk[]; highlights: readonly HunkHighlights[] }): ReactNode {
  const paired = useMemo(() => hunks.map(hunk => ({ header: hunkHeader(hunk), rows: splitRows(hunk) })), [hunks])
  const columns = useRef<Record<'left' | 'right', HTMLDivElement | null>>({ left: null, right: null })
  const offsets = useRef({ left: { scrollLeft: 0, scrollTop: 0 }, right: { scrollLeft: 0, scrollTop: 0 } })
  const follow = (side: 'left' | 'right') => (event: UIEvent<HTMLDivElement>): void => {
    const peer = side === 'left' ? 'right' : 'left'
    const other = columns.current[peer]
    /* v8 ignore next -- Both column refs are attached before browser scroll events can run. */
    if (other === null) return
    for (const axis of ['scrollLeft', 'scrollTop'] as const) {
      const value = event.currentTarget[axis]
      if (offsets.current[side][axis] === value) continue
      offsets.current[side][axis] = value
      other[axis] = value
      // Record the browser-clamped offset so its scroll event cannot pull the source back.
      offsets.current[peer][axis] = other[axis]
    }
  }
  return (
    <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      {(['left', 'right'] as const).map(side => (
        <div key={side} className={`grid min-w-0 grid-cols-[minmax(max-content,100%)] content-start overflow-x-scroll overscroll-none${side === 'right' ? ' border-l border-solid border-input' : ''}`} data-diff-side={side}
          ref={(element) => { columns.current[side] = element }} onScroll={follow(side)}>
          {paired.map((hunk, position) => (
            <section key={position} className={HUNK_CLASS}>
              <div className={HUNK_HEADER_CLASS} data-diff-hunk-header>{hunk.header}</div>
              {hunk.rows.map((row, at) => {
                const cell = row[side]
                const spans = cell === undefined ? undefined : highlights[position]?.[side === 'left' ? 'old' : 'new']?.get(cell.no)
                return (
                  <div key={at} className={`box-border grid min-h-[22px] w-max min-w-full grid-cols-[var(--ling-gutter,3.5em)_max-content] leading-5.5 whitespace-pre ${cell === undefined ? EMPTY_CLASS : KIND_CLASS[cell.kind]}`} data-diff-line={splitRowKind(row)}>
                    <span className={numberClass(cell?.kind)}>{cell?.no ?? ''}</span>
                    <DiffText text={cell?.text ?? ''} spans={spans} muted={cell?.kind === 'context'} />
                  </div>
                )
              })}
            </section>
          ))}
        </div>
      ))}
    </div>
  )
}

/** The hunks of a text comparison with their line numbers, unified or side by side. */
function TextDiff({ diff, split, wrap, t }: { diff: Extract<ChangesDiff, { kind: 'text' }>; split: boolean; wrap: boolean } & PropsLocale<typeof NS>): ReactNode {
  const note = noteOf(diff)
  const { hunks, truncated } = useMemo(() => renderedHunks(diff.hunks), [diff.hunks])
  const highlighter = useCodeHighlighter(languageForPath(diff.path))
  const highlights = useMemo(() => hunks.map(hunk => hunkHighlights(hunk, highlighter)), [hunks, highlighter])
  return (
    <div
      className={`min-h-0 flex-1 overflow-auto pt-2 pb-4 text-[length:var(--dsh-code-font-size,var(--text-xs))] leading-normal font-mono font-normal [body[data-code-display^='plain']_&]:[--ling-gutter:0px] ${!split && !wrap ? 'grid grid-cols-[minmax(max-content,100%)] content-start' : 'flex flex-col'}`}
      data-review-view={split ? 'split' : 'unified'}
      data-review-wrap={wrap || undefined}
    >
      {note !== undefined && <p className="m-0 px-4 pt-1 pb-2 text-sm font-normal font-sans text-muted-foreground" data-diff-note={hunks.length === 0 ? 'empty' : 'metadata'}>{t(note)}</p>}
      {diff.coarse && <p className="m-0 px-4 pt-1 pb-2 text-sm font-normal font-sans text-muted-foreground" data-diff-coarse>{t('diff.coarse')}</p>}
      {truncated && <p className="m-0 px-4 pt-1 pb-2 text-sm font-normal font-sans text-muted-foreground" data-diff-truncated>{t('diff.truncated', { count: String(MAX_RENDERED_LINES) })}</p>}
      {split && !wrap ? <SplitColumns hunks={hunks} highlights={highlights} /> : hunks.map((hunk, position) => {
        const highlighted = highlights[position]
        return <section key={position} className={HUNK_CLASS}>
          <div className={HUNK_HEADER_CLASS} data-diff-hunk-header>{hunkHeader(hunk)}</div>
          {split ? splitRows(hunk).map((row, at) => (
            <div key={at} className={`grid min-h-[22px] grid-cols-[minmax(0,1fr)_minmax(0,1fr)] leading-5.5 ${wrap ? 'whitespace-pre-wrap' : 'whitespace-pre'}`} data-diff-line={splitRowKind(row)}>
              <span className={`box-border grid min-w-0 grid-cols-[var(--ling-gutter,3.5em)_minmax(0,1fr)] ${row.left === undefined ? EMPTY_CLASS : KIND_CLASS[row.left.kind]}`}>
                <span className={numberClass(row.left?.kind)}>{row.left?.no ?? ''}</span>
                <DiffText text={row.left?.text ?? ''} spans={row.left === undefined ? undefined : highlighted?.old?.get(row.left.no)} muted={row.left?.kind === 'context'} wrap={wrap} />
              </span>
              <span className={`box-border grid min-w-0 grid-cols-[var(--ling-gutter,3.5em)_minmax(0,1fr)] border-l border-solid border-input ${row.right === undefined ? EMPTY_CLASS : KIND_CLASS[row.right.kind]}`}>
                <span className={numberClass(row.right?.kind)}>{row.right?.no ?? ''}</span>
                <DiffText text={row.right?.text ?? ''} spans={row.right === undefined ? undefined : highlighted?.new?.get(row.right.no)} muted={row.right?.kind === 'context'} wrap={wrap} />
              </span>
            </div>
          )) : hunkRows(hunk).map((row, at) => (
            <div key={at} className={`box-border grid min-h-[22px] grid-cols-[var(--ling-gutter,3.5em)_var(--ling-gutter,3.5em)_1.2em_minmax(0,1fr)] leading-5.5 ${wrap ? 'whitespace-pre-wrap' : 'whitespace-pre'} ${KIND_CLASS[row.kind]}`} data-diff-line={row.kind}>
              <span className={numberClass(row.kind)}>{row.old ?? ''}</span>
              <span className={numberClass(row.kind)}>{row.new ?? ''}</span>
              <span className={signClass(row.kind)}>{row.kind === 'add' ? '+' : row.kind === 'del' ? '-' : ' '}</span>
              <DiffText text={row.text} spans={row.kind === 'add' ? highlighted?.new?.get(row.new as number) : highlighted?.old?.get(row.old as number)} muted={row.kind === 'context'} wrap={wrap} />
            </div>
          ))}
        </section>
      })}
    </div>
  )
}
