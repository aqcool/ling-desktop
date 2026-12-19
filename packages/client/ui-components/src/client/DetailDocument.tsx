import { Button as UiButton } from './components/ui/button.tsx'
import { pulseMotion } from './loopMotion.ts'
import { useMemo, type ReactNode } from 'react'

import { MarkdownText, type MarkdownLabels, type MarkdownPathImages } from './markdown/MarkdownText.tsx'
import { StateDot } from './StateDot.tsx'

/** One read of a long Markdown description, such as a plugin's detail document. */
export type DetailDocumentState =
  | { readonly status: 'loading' }
  | { readonly status: 'found'; readonly markdown: string }
  | { readonly status: 'none' }
  | { readonly status: 'error'; readonly message: string }

/** A read as owners track it: in flight, settled with a document or none, or failed with a localized message. */
export type DetailDocumentRead =
  | undefined
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly markdown: string | undefined }
  | { readonly status: 'error'; readonly message: string }

/**
 * The state {@link DetailDocument} shows for an owner's read: loading until it settles, then the document, none, or the
 * failure.
 * @param read - the owner's read; undefined before it starts.
 * @returns the state to show.
 */
export function detailDocumentState(read: DetailDocumentRead): DetailDocumentState {
  if (read?.status === 'ready') return read.markdown === undefined ? { status: 'none' } : { status: 'found', markdown: read.markdown }
  return read?.status === 'error' ? read : { status: 'loading' }
}

/** Translated strings of a detail document's chrome, as an owner's dictionary supplies them. */
export interface DetailDocumentCopy {
  readonly title: string
  readonly loading: string
  readonly retry: string
  readonly copy: string
  readonly copied: string
  readonly codeBlock: string
  readonly wrap: string
  readonly unwrap: string
  readonly footnotes: string
}

/**
 * Assemble reference-stable labels for {@link DetailDocument} from translated strings.
 * @param copy - the translated strings.
 * @returns labels that keep their identity while the strings stay equal.
 */
export function useDetailDocumentLabels(copy: DetailDocumentCopy): DetailDocumentLabels {
  const { title, loading, retry, footnotes } = copy
  const { copy: copyLabel, copied: copiedLabel, codeBlock: codeLabel, wrap: wrapLabel, unwrap: unwrapLabel } = copy
  const markdown = useMemo(() => ({ code: { copyLabel, copiedLabel, toolbarLabels: { codeLabel, wrapLabel, unwrapLabel } }, footnotes }),
    [copyLabel, copiedLabel, codeLabel, wrapLabel, unwrapLabel, footnotes])
  return useMemo(() => ({ title, loading, retry, markdown }), [title, loading, retry, markdown])
}

/** Localized chrome of a detail document. */
export interface DetailDocumentLabels {
  /** Accessible name of the scrollable document region; the section shows no heading of its own. */
  readonly title: string
  /** Accessible name of the loading placeholder. */
  readonly loading: string
  /** Retry button text. */
  readonly retry: string
  readonly markdown: MarkdownLabels
}

/**
 * A section showing a long Markdown description, without a heading of its own: three skeleton lines while it loads, the
 * document once found, or the owner's failure message with a retry. Nothing renders for `none`. A document taller than
 * the section's height limit scrolls inside it, and the scroll region, named by `labels.title`, takes keyboard focus.
 * Raw HTML is omitted, relative links stay text, and only images the owner's `images` resolver accepts, or absolute
 * HTTP(S) images, load.
 * @param props.state - the read to show.
 * @param props.labels - localized region name, placeholder name, retry text, and Markdown chrome; keep `markdown` reference-stable.
 * @param props.images - resolves the document's relative image destinations to displayable URLs.
 * @param props.onRetry - reads the document again after a failure.
 * @returns the section, or null.
 */
export function DetailDocument({ state, labels, images, onRetry }: {
  readonly state: DetailDocumentState
  readonly labels: DetailDocumentLabels
  readonly images?: MarkdownPathImages | undefined
  readonly onRetry: () => void
}): ReactNode {
  if (state.status === 'none') return null
  let body: ReactNode
  switch (state.status) {
    case 'found':
      body = (
        <div className="min-w-0 max-h-[min(560px,60vh)] overflow-y-auto border-0 border-y border-solid border-y-border [scrollbar-gutter:stable] py-3 [overflow-wrap:anywhere] focus-visible:[outline:3px_solid_var(--ring,var(--primary))] focus-visible:outline-offset-[3px]" role="region" aria-label={labels.title} tabIndex={0}>
          <MarkdownText text={state.markdown} labels={labels.markdown} pathImages={images} omitHtml />
        </div>
      )
      break
    case 'error':
      body = (
        <div className="flex items-center gap-2.5">
          <p className="inline-flex items-center gap-1.5 m-0 text-sm leading-5 text-destructive" role="alert"><StateDot state="error" />{state.message}</p>
          <UiButton type="button" variant="outline" size="sm" onClick={onRetry}>{labels.retry}</UiButton>
        </div>
      )
      break
    case 'loading':
      body = (
        <div className="flex flex-col gap-2.5" role="status" aria-label={labels.loading} aria-busy="true">
          <span ref={pulseMotion} className="block h-3 rounded-sm bg-muted  w-[min(480px,90%)]" />
          <span ref={pulseMotion} className="block h-3 rounded-sm bg-muted  w-[min(480px,90%)]" />
          <span ref={pulseMotion} className="block h-3 rounded-sm bg-muted  w-[min(240px,50%)]" />
        </div>
      )
      break
  }
  return (
    <section className="flex flex-col gap-3 min-w-0" data-detail-document>
      {body}
    </section>
  )
}
