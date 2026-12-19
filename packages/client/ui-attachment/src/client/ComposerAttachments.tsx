import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  ComposerAttachment, ComposerAttachmentsProps, ComposerImageAttachment,
} from '@deepseek-ai/dsh-client-ui-conversation/client'
import { TooltipContent, TooltipTrigger, UiTooltip, UiButton, Attachment, AttachmentAction, IconCloseOutlineRegular, IconRefreshOutlineRegular, IconWarningOutlineRegular } from '@deepseek-ai/dsh-client-ui-components/client'
import { AttachmentRail } from '../AttachmentRail.tsx'
import type { AttachmentRailItem } from '../AttachmentRail.tsx'
import { DropOverlay } from '../DropOverlay.tsx'
import { FileCard } from '../FileCard.tsx'
import { ImageLightbox, pulseMotion } from '@deepseek-ai/dsh-client-ui-components/client'
import { attachmentRailLabels, dropOverlayLabels, fileCardLabels, lightboxLabels } from './labels.ts'
import { installDocumentDropEvents } from './drop-events.ts'
import type { InjectFace } from '@deepseek-ai/dsh-client-ui-slots/client'

const RAIL_CLASS = 'w-full min-w-0 px-3 pt-3'
const THUMBNAIL_CLASS = 'relative flex h-6 max-w-44 cursor-zoom-in items-center justify-start gap-1.5 overflow-hidden rounded-md p-0 text-xs font-normal [&_img]:block [&_img]:size-4 [&_img]:shrink-0 [&_img]:rounded-[4px] [&_img]:ring-1 [&_img]:ring-border [&_img]:object-cover'
const THUMBNAIL_FAILED_CLASS = 'cursor-pointer border-destructive [&_img]:opacity-40'
const THUMBNAIL_REFUSED_CLASS = 'cursor-default'
const FAILURE_GLYPH_CLASS = 'absolute left-0 grid size-4 place-items-center rounded bg-background/85 text-destructive'
const PROGRESS_TRACK_CLASS = 'pointer-events-none absolute inset-x-2 bottom-1.5 h-0.5 overflow-hidden rounded-xs bg-muted'
const PROGRESS_BAR_CLASS = 'block h-full w-[35%] rounded-[inherit] bg-primary'

/** Rail item retaining its browser-owned attachment for callbacks. */
interface ComposerRailItem extends AttachmentRailItem {
  attachment: ComposerAttachment
}

/** File transfer lookup injected by this attachment implementation. */
export interface ComposerAttachmentsInjected {
  readonly readFileDrag: (transfer: DataTransfer) => File | undefined
}

/** The owner share and locale seat the attachment rail reads from its slot props. */
type ComposerAttachmentsInput = Pick<ComposerAttachmentsProps,
  | 'attachments' | 'canAcceptDrop' | 'onAddFiles' | 'onRemoveAttachment' | 'uploads' | 'onRetryFile'
  | 'uploadFailureText' | 'dropLimits' | 't' | 'useDocumentPortal'>

/** One rail item: the pending-file card, or the image thumbnail with its progress and removal. */
function ComposerRailCard({ attachment, uploads, t, uploadFailureText, onRemove, onRetry, onOpenPreview }: {
  readonly attachment: ComposerAttachment
  readonly uploads: ComposerAttachmentsInput['uploads']
  readonly t: ComposerAttachmentsInput['t']
  readonly uploadFailureText: ComposerAttachmentsInput['uploadFailureText']
  readonly onRemove: ComposerAttachmentsInput['onRemoveAttachment']
  readonly onRetry: ComposerAttachmentsInput['onRetryFile']
  readonly onOpenPreview: (attachment: ComposerImageAttachment) => void
}) {
  const remove = useCallback((): void => { onRemove(attachment.id) }, [attachment.id, onRemove])
  const retry = useCallback((): void => { onRetry(attachment.id) }, [attachment.id, onRetry])
  const upload = uploads[attachment.id]
  if (attachment.kind === 'file') {
    return (
      <FileCard
        name={attachment.file.name || t('file.label')}
        bytes={attachment.file.size}
        state={upload === undefined || upload.status === 'uploading'
          ? 'uploading'
          : upload.status === 'ready' ? 'ready' : 'error'}
        {...upload?.status === 'uploading' && upload.total !== undefined && upload.total > 0
          ? { progress: upload.loaded / upload.total }
          : {}}
        labels={fileCardLabels(t, attachment.file.name)}
        onRemove={remove}
        onRetry={retry}
      />
    )
  }
  // An uploading image shows its progress; a failed upload turns the thumbnail into its retry
  // control, except one the Host refused, which explains why and leaves removal as the way out.
  // The refusal is the only explanation of its warning, so a tap or click also pins it.
  const name = attachment.file.name || t('image.pending')
  const refusal = upload?.status === 'error' && upload.reason !== undefined
    ? uploadFailureText(upload.reason)
    : undefined
  const retryHandlers = { onClick: () => { onRetry(attachment.id) } }
  const openOriginalHandlers = { onClick: () => { onOpenPreview(attachment) } }
  const removeHandlers = { onClick: () => { onRemove(attachment.id) } }
  return (
    <Attachment size="sm" className="max-w-60 flex-nowrap" state={upload?.status === 'uploading' ? 'uploading' : upload?.status === 'error' ? 'error' : 'done'}>
      {refusal !== undefined
        ? (
          <UiTooltip delayMs={300} openOnClick>
            <TooltipTrigger asChild>
              <UiButton variant="ghost" size="sm"
                type="button"
                className={`${THUMBNAIL_CLASS} ${THUMBNAIL_FAILED_CLASS} ${THUMBNAIL_REFUSED_CLASS}`}
                aria-label={refusal}
              >
                <img src={attachment.previewUrl} alt="" />
                <span className="truncate">{name}</span>
                <span className={FAILURE_GLYPH_CLASS} aria-hidden><IconWarningOutlineRegular size={16} /></span>
              </UiButton>
            </TooltipTrigger>
            <TooltipContent side="top" portal>{refusal}</TooltipContent>
          </UiTooltip>
        )
        : upload?.status === 'error'
          ? (
            <UiTooltip delayMs={300}>
              <TooltipTrigger asChild>
                <UiButton variant="ghost" size="sm"
                  type="button"
                  className={`${THUMBNAIL_CLASS} ${THUMBNAIL_FAILED_CLASS}`}
                  aria-label={t('file.retry', { name })}
                  {...retryHandlers}
                >
                  <img src={attachment.previewUrl} alt="" />
                  <span className="truncate">{name}</span>
                  <span className={FAILURE_GLYPH_CLASS} aria-hidden><IconRefreshOutlineRegular size={16} /></span>
                </UiButton>
              </TooltipTrigger>
              <TooltipContent side="top" portal>{t('file.uploadFailed')}</TooltipContent>
            </UiTooltip>
          )
          : (
            <UiButton variant="ghost" size="sm"
              type="button"
              className={THUMBNAIL_CLASS}
              title={t('image.openOriginal')}
              aria-busy={upload?.status === 'uploading'}
              {...openOriginalHandlers}
            >
              <img src={attachment.previewUrl} alt="" />
              <span className="truncate">{name}</span>
            </UiButton>
          )}
      {upload?.status === 'uploading' && (
        <span className={PROGRESS_TRACK_CLASS} aria-hidden>
          <span
            ref={upload.total === undefined || upload.total <= 0 ? pulseMotion : undefined}
            className={upload.total === undefined || upload.total <= 0
              ? PROGRESS_BAR_CLASS
              : `${PROGRESS_BAR_CLASS} transition-[width] duration-200`}
            style={upload.total === undefined || upload.total <= 0
              ? undefined
              : { width: `${String(Math.min(1, upload.loaded / upload.total) * 100)}%` }}
          />
        </span>
      )}
      <AttachmentAction type="button"
        aria-label={t('image.remove', { name })}
        {...removeHandlers}
      >
        <IconCloseOutlineRegular size={12} />
      </AttachmentAction>
    </Attachment>
  )
}

/** Draft image previews, pending-file cards, drop target, and original-image preview. */
export function ComposerAttachments({
  attachments, canAcceptDrop, onAddFiles, onRemoveAttachment, uploads, onRetryFile, uploadFailureText, dropLimits, t, readFileDrag,
  useDocumentPortal,
}: ComposerAttachmentsInput & InjectFace<ComposerAttachmentsInjected>) {
  const Portal = useDocumentPortal()
  const [preview, setPreview] = useState<ComposerImageAttachment | null>(null)
  const [dragActive, setDragActive] = useState(false)
  const dragDepth = useRef(0)
  const closePreview = useCallback(() => { setPreview(null) }, [])
  useEffect(() => {
    if (preview !== null && !attachments.some(attachment => attachment.id === preview.id)) setPreview(null)
  }, [attachments, preview])

  useEffect(() => {
    return installDocumentDropEvents(canAcceptDrop, onAddFiles, dragDepth, setDragActive, readFileDrag)
  }, [canAcceptDrop, onAddFiles, readFileDrag])

  const railItems = useMemo<ComposerRailItem[]>(() => attachments.map(attachment => ({
    id: attachment.id,
    attachment,
  })), [attachments])
  const renderRailItem = useCallback((item: ComposerRailItem) => (
    <ComposerRailCard
      attachment={item.attachment}
      uploads={uploads}
      t={t}
      uploadFailureText={uploadFailureText}
      onRemove={onRemoveAttachment}
      onRetry={onRetryFile}
      onOpenPreview={setPreview}
    />
  ), [onRemoveAttachment, onRetryFile, setPreview, t, uploadFailureText, uploads])

  return (
    <>
      {dragActive && (
        <DropOverlay
          Portal={Portal}
          disabled={!canAcceptDrop}
          labels={dropOverlayLabels(t, canAcceptDrop, dropLimits)}
        />
      )}
      {railItems.length > 0 && (
        <div className={RAIL_CLASS}>
          <AttachmentRail
            items={railItems}
            labels={attachmentRailLabels(t)}
            renderItem={renderRailItem}
          />
        </div>
      )}
      {preview !== null && (
        <ImageLightbox
          src={preview.previewUrl}
          alt={preview.file.name || t('image.original')}
          labels={lightboxLabels(t)}
          onClose={closePreview}
        />
      )}
    </>
  )
}
