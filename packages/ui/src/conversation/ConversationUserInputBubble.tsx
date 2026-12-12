import AIChat from "@/components/kokonutui/ai-chat.js";
import type { ImageFilePreviewContext } from "@/hooks/useImageFilePreview.js";
import type { ChannelContentPart } from "@ling/shared";
import { ChannelMentionContent } from "@/conversation/ChannelMentionContent.js";
import { ConversationUserInputBody } from "@/conversation/ConversationUserInputBody.js";
import { ConversationUserInputContent } from "@/conversation/ConversationUserInputContent.js";

/** 正式消息和准备态共用完整正文渲染；状态由消息来源行展示。 */
export function ConversationUserInputBubble({
  text,
  contentParts,
  rowId,
  attachments,
  contextAttachmentCount,
  imagePreviewContext,
}: {
  text: string;
  contentParts?: readonly ChannelContentPart[];
  rowId: string | number;
  attachments?: readonly unknown[];
  contextAttachmentCount?: number;
  imagePreviewContext?: ImageFilePreviewContext;
}) {
  if (!text.trim()) return null;
  return (
    <AIChat>
      {text.trim() ? (
        <ConversationUserInputBody contentText={text} rowId={rowId}>
          {contentParts?.some((part) => part.type === "channelMention") ? (
            <ChannelMentionContent parts={contentParts} text={text} />
          ) : (
            <ConversationUserInputContent
              text={text}
              imagePreviewContext={imagePreviewContext}
              attachments={attachments}
              contextAttachmentCount={contextAttachmentCount}
            />
          )}
        </ConversationUserInputBody>
      ) : null}
    </AIChat>
  );
}
