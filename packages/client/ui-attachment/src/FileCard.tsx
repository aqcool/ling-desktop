import { Progress, UiButton, UiCard, fileExtension, FileTypeIcon, fileSizeText, IconCloseFillRegular, Spinner } from '@deepseek-ai/dsh-client-ui-primitives/client'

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
    <UiCard
      className={retryable
        ? 'group relative flex-row h-13 w-[216px] shrink-0 items-center gap-2.5 overflow-hidden border-destructive/50 py-0 pr-7 pl-2.5'
        : 'group relative flex-row h-13 w-[216px] shrink-0 items-center gap-2.5 overflow-hidden py-0 pr-7 pl-2.5'}
      data-slot="ai-attachment-card"
      title={name}
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground" aria-hidden>
        {state === 'uploading'
          ? <Spinner aria-hidden="true" aria-label={undefined} />
          : <FileTypeIcon path={name} />}
      </span>
      {retryable
        ? (
          <UiButton variant="ghost" size="sm"
            type="button"
            className="flex min-w-0 flex-1 flex-col items-start gap-0.5 p-0 text-left"
            aria-label={labels.retry}
            onClick={onRetry}>
            <span className="w-full truncate text-sm font-medium leading-4 text-foreground">{name}</span>
            <span className="w-full truncate text-xs leading-3.5 text-destructive">{meta}</span>
          </UiButton>
        )
        : (
          <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5" aria-label={labels.label}>
            <span className="w-full truncate text-sm font-medium leading-4 text-foreground">{name}</span>
            <span className="w-full truncate text-xs leading-3.5 text-muted-foreground">{meta}</span>
          </span>
        )}
      <UiButton variant="ghost" size="icon-xs"
        type="button"
        className="absolute top-1.5 right-1.5"
        aria-label={labels.remove}
        onClick={onRemove}>
        <IconCloseFillRegular size={12} />
      </UiButton>
      {state === 'uploading' && (
        <Progress aria-label={labels.label} value={progress === undefined ? null : Math.min(1, Math.max(0, progress)) * 100}
          className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5" />
      )}
    </UiCard>
  )
}
