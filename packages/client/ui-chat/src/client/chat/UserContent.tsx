/** Reusable user contents inside a caller-owned message row. */
import { Fragment, useCallback } from 'react'
import type { FactoryComponentPropsOf } from '@deepseek-ai/dsh-client-ui-slots/client'
import { fileExtension, FileTypeIcon, fileSizeText, JsonBlock, UserMessageBubble } from '@deepseek-ai/dsh-client-ui-primitives/client'

const USER_STACK_CLASS = 'flex min-w-0 max-w-[85%] flex-col items-end gap-2'
const ATTACHMENT_ROW_CLASS = 'flex max-w-full flex-wrap justify-end gap-2'
const FILE_CARD_CLASS = 'box-border inline-flex min-h-16 w-[240px] flex-[0_0_240px] items-center gap-2.5 rounded-lg border border-border bg-[var(--background,transparent)] px-3 py-2'
const FILE_NAME_CLASS = 'truncate text-sm font-medium leading-5.5 text-foreground'
const FILE_META_CLASS = 'truncate text-xs leading-[15px] text-muted-foreground'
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
              <span key={`file:${index}`} className={FILE_CARD_CLASS} title={attachment.file.name}>
                <FileTypeIcon path={attachment.file.name} className="size-7 flex-none" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className={FILE_NAME_CLASS}>{attachment.file.name}</span>
                  <span className={FILE_META_CLASS}>
                    {[fileExtension(attachment.file.name).toUpperCase().slice(0, 8), fileSizeText(attachment.file.bytes)]
                      .filter(Boolean).join(' ')}
                  </span>
                </span>
              </span>
            ))}
        </div>
      )}
      {showBubble && <UserMessageBubble
        data-message-bubble=""
        data-text-interaction-source=""
        className="rounded-[20px] rounded-br-md bg-transparent bg-linear-to-b from-zinc-50 to-zinc-100 text-pretty leading-snug text-zinc-800 shadow-[inset_0_1px_0_rgb(255_255_255),0_1px_2px_rgb(0_0_0/0.04)] ring-1 ring-black/5 dark:from-zinc-800 dark:to-zinc-800/80 dark:text-zinc-100 dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.06)] dark:ring-white/6"
      >
        {renderFactorySlot('conversation.user.text', { text, facts, interactive, ellipsis })}
        {extraBlocks.map((block, index) => (
          <JsonBlock key={index} label={t('message.extraBlock')} payload={block} truncatedLabel={truncated} />
        ))}
      </UserMessageBubble>}
      {referenceLabels.length > 0 && (
        <div className={REFERENCE_SUMMARY_CLASS}>
          {t('message.referenceSummary', { labels: referenceLabels.join(t('message.referenceSeparator')) })}
        </div>
      )}
    </div>
  )
}
