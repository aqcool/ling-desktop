import { Progress, Attachment, AttachmentContent, AttachmentAction, AttachmentActions, AttachmentMedia, AttachmentTitle, AttachmentDescription, AttachmentTrigger, fileExtension, FileTypeIcon, fileSizeText, IconCloseOutlineRegular, Spinner } from '@deepseek-ai/dsh-client-ui-components/client'

/** Localized strings consumed by one pending-file card. */
export interface FileCardLabels {
  /** Card body announcement, e.g. "Pending file {name}". */
  readonly label: string
  /** Remove-button label. */
  readonly remove: string
  /** Status line while the upload is in flight. */
  readonly uploading: string
  /** Status line and retry affordance after a failed upload. */
  readonly failed: string
  /** Retry-button label. */
  readonly retry: string
}

/** Upload display state resolved by the owner. */
export type FileCardState = 'uploading' | 'ready' | 'error'

/** One pending file card: type glyph, name, size or upload status, remove, retry. */
export function FileCard({
  name, bytes, state, progress, labels, onRemove, onRetry,
}: {
  name: string
  bytes: number
  state: FileCardState
  progress?: number
  labels: FileCardLabels
  onRemove: () => void
  onRetry: () => void
}) {
  const extension = fileExtension(name).toUpperCase().slice(0, 8)
  const meta = state === 'uploading'
    ? labels.uploading
    : state === 'error'
      ? labels.failed
      : [extension, fileSizeText(bytes)].filter(part => part !== '').join(' ')
  const retryable = state === 'error'
  return (
    <Attachment size="sm" state={state === 'ready' ? 'done' : state} className="max-w-60 flex-nowrap overflow-hidden" title={name}>
      <AttachmentMedia>
        {state === 'uploading' ? <Spinner aria-hidden="true" aria-label={undefined} /> : <FileTypeIcon path={name} />}
      </AttachmentMedia>
      <AttachmentContent aria-label={labels.label}>
        <AttachmentTitle>{name}</AttachmentTitle>
        <AttachmentDescription>{meta}</AttachmentDescription>
      </AttachmentContent>
      {retryable && <AttachmentTrigger aria-label={labels.retry} onClick={onRetry} />}
      <AttachmentActions>
        <AttachmentAction type="button" aria-label={labels.remove} onClick={onRemove}>
          <IconCloseOutlineRegular size={12} />
        </AttachmentAction>
      </AttachmentActions>
      {state === 'uploading' && (
        <Progress aria-label={labels.label} value={progress === undefined ? null : Math.min(1, Math.max(0, progress)) * 100}
          className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5" />
      )}
    </Attachment>
  )
}
