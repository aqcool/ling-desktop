/** Reusable user contents inside a caller-owned message row. */
import { Fragment, useCallback } from 'react'
import type { FactoryComponentPropsOf } from '@deepseek-ai/dsh-client-ui-slots/client'
import { fileExtension, FileTypeIcon, fileSizeText, JsonBlock, Bubble, BubbleContent, Attachment, AttachmentContent, AttachmentDescription, AttachmentMedia, AttachmentTitle } from '@deepseek-ai/dsh-client-ui-components/client'

const USER_STACK_CLASS = 'flex min-w-0 w-full flex-col items-end gap-2'
const ATTACHMENT_ROW_CLASS = 'flex max-w-full flex-wrap justify-end gap-2'
const REFERENCE_SUMMARY_CLASS = 'text-[length:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))] leading-normal text-muted-foreground'

const EMPTY_LABELS: readonly string[] = []

/**
 * Render prepared text, ordered attachments, and references without message chrome.
 * The caller owns row identity, pending/echo state, time, and message actions.
 * @param props - prepared content, facts, authorized image loader, and framework Factory/locale seats.
 * @returns the content stack using the existing user-message layout.
 */
export function UserContent({ content, loadImage, facts, interactive = false, ellipsis = false, renderSlot, renderFactorySlot, t }:
FactoryComponentPropsOf<'conversation.chat.user.content'>) {
  const { text, attachments, extraBlocks, referenceLabels = EMPTY_LABELS } = content
  const compactImages = attachments.length > 1
  const truncated = useCallback((total: number): string => t('json.truncated', { total }), [t])
  const showBubble = text !== '' || extraBlocks.length > 0
  return (
    <div className={USER_STACK_CLASS}>
      {attachments.length > 0 && (
        <div className={ATTACHMENT_ROW_CLASS} data-message-attachments>
          {attachments.map((attachment, index) => attachment.type === 'image'
            ? (
              <Fragment key={`image:${index}`}>
                {renderSlot('conversation.chat.user.images', {
                  images: [attachment.image], loadImage, align: 'end', compact: compactImages,
                })}
              </Fragment>
            )
            : (
              <Attachment key={`file:${index}`} className="w-60" title={attachment.file.name}>
                <AttachmentMedia><FileTypeIcon path={attachment.file.name} /></AttachmentMedia>
                <AttachmentContent>
                  <AttachmentTitle>{attachment.file.name}</AttachmentTitle>
                  <AttachmentDescription>
                    {[fileExtension(attachment.file.name).toUpperCase().slice(0, 8), fileSizeText(attachment.file.bytes)]
                      .filter(Boolean).join(' ')}
                  </AttachmentDescription>
                </AttachmentContent>
              </Attachment>
            ))}
        </div>
      )}
      {showBubble && (
        <Bubble align="end" variant="muted">
          <BubbleContent className="whitespace-pre-wrap" data-message-bubble="" data-text-interaction-source="">
            {renderFactorySlot('conversation.user.text', { text, facts, interactive, ellipsis })}
            {extraBlocks.map((block, index) => (
              <JsonBlock key={index} label={t('message.extraBlock')} payload={block} truncatedLabel={truncated} />
            ))}
          </BubbleContent>
        </Bubble>
      )}
      {referenceLabels.length > 0 && (
        <div className={REFERENCE_SUMMARY_CLASS}>
          {t('message.referenceSummary', { labels: referenceLabels.join(t('message.referenceSeparator')) })}
        </div>
      )}
    </div>
  )
}
