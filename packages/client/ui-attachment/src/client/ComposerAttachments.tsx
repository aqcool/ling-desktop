import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  ComposerAttachment, ComposerAttachmentsProps, ComposerImageAttachment,
} from '@deepseek-ai/dsh-client-ui-conversation/client'
import { TooltipContent, TooltipTrigger, UiTooltip, UiButton, IconCloseFillRegular, IconRefreshOutlineRegular, IconWarningOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { AttachmentRail } from '../AttachmentRail.tsx'
import type { AttachmentRailItem } from '../AttachmentRail.tsx'
import { DropOverlay } from '../DropOverlay.tsx'
import { FileCard } from '../FileCard.tsx'
import { ImageLightbox, pulseMotion } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { attachmentRailLabels, dropOverlayLabels, fileCardLabels, lightboxLabels } from './labels.ts'
import { installDocumentDropEvents } from './drop-events.ts'
import type { InjectFace } from '@deepseek-ai/dsh-client-ui-slots/client'

const RAIL_CLASS = '-mb-1.5 min-w-0 px-2.5 pt-0.5'
const IMAGE_ITEM_CLASS = 'group relative size-16'
const THUMBNAIL_CLASS = 'size-16 cursor-zoom-in overflow-hidden p-0 [&_img]:block [&_img]:size-full [&_img]:object-cover'
const THUMBNAIL_FAILED_CLASS = 'cursor-pointer border-destructive [&_img]:opacity-40'
const THUMBNAIL_REFUSED_CLASS = 'cursor-default'
const FAILURE_GLYPH_CLASS = 'absolute inset-0 grid place-items-center text-destructive'
const PROGRESS_TRACK_CLASS = 'pointer-events-none absolute inset-x-2 bottom-1.5 h-0.5 overflow-hidden rounded-xs bg-muted'
const PROGRESS_BAR_CLASS = 'block h-full w-[35%] rounded-[inherit] bg-primary'
const REMOVE_CLASS = 'absolute top-1 right-1 z-[1] grid size-[18px] place-items-center p-0 opacity-0 transition-opacity duration-200 ease-in-out  focus-visible:opacity-100 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:none),(pointer:coarse)]:opacity-100 motion-reduce:transition-none'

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
    <div className={IMAGE_ITEM_CLASS}>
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
              <img src={attachment.previewUrl} alt={name} />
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
      <UiButton variant="ghost" size="icon-sm"
        type="button"
        className={REMOVE_CLASS}
        aria-label={t('image.remove', { name })}
        {...removeHandlers}
      >
        <IconCloseFillRegular size={12} />
      </UiButton>
    </div>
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
