import type { Message } from "@earendil-works/pi-ai";
import type { AgentSession } from "@earendil-works/pi-coding-agent";
import type { MessageId, ModelInputMessage, ModelMessageContentBlock } from "@ling/contracts";

// 供桌面消息投影使用。实际发送的消息仍来自 Pi 的 context 与 convertToLlm。
export function projectPiMessages(messages: readonly Message[]): ModelInputMessage[] {
  return messages.map((message): ModelInputMessage => {
    if (message.role === "assistant") {
      return {
        role: "assistant",
        content: message.content.flatMap((block): ModelMessageContentBlock[] => {
          if (block.type === "text") return [{ type: "text", text: block.text }];
          if (block.type === "thinking") return [{ type: "reasoning", text: block.thinking }];
          return [];
        }),
        toolCalls: message.content.flatMap((block) =>
          block.type === "toolCall"
            ? [{ id: block.id, name: block.name, input: block.arguments }]
            : [],
        ),
      };
    }
    const content =
      typeof message.content === "string"
        ? message.content
        : message.content.map(
            (block): ModelMessageContentBlock =>
              block.type === "text"
                ? { type: "text", text: block.text }
                : {
                    type: "image",
                    mediaType: block.mimeType,
                    dataUrl: `data:${block.mimeType};base64,${block.data}`,
                  },
          );
    return message.role === "toolResult"
      ? {
          role: "tool",
          content,
          toolName: message.toolName,
          toolCallId: message.toolCallId,
          isError: message.isError,
        }
      : { role: message.role, content };
  });
}

export function desktopEntries(
  session: AgentSession,
  start: number,
  anchors: WeakMap<object, MessageId>,
) {
  const entries = session.sessionManager.getEntries().slice(start);
  const firstAssistant = entries.findIndex(
    (e) => e.type === "message" && e.message.role === "assistant",
  );
  return entries
    .flatMap((entry, index) => {
      if (
        entry.type === "message" &&
        entry.message.role === "user" &&
        firstAssistant >= 0 &&
        index > firstAssistant
      ) {
        // Pi 扩展的跟进提示只进入原生上下文，桌面的主输入行由准入命令产生。
        return [
          JSON.stringify({
            type: "custom_message",
            id: entry.id,
            parentId: entry.parentId,
            timestamp: entry.timestamp,
            customType: "pi.followUp",
            content: entry.message.content,
            display: false,
          }),
        ];
      }
      if (entry.type === "message") {
        // Pi 将重试前的失败尝试留在原生历史里。供应商错误正文只供 Pi 当场判断，不随历史落盘。
        if (entry.message.role === "assistant" && entry.message.stopReason === "error")
          return [
            JSON.stringify({
              ...entry,
              message: { ...entry.message, errorMessage: "Desktop model request failed" },
            }),
          ];
        const messageId = anchors.get(entry.message);
        return messageId
          ? [
              JSON.stringify(entry),
              JSON.stringify({
                type: "custom",
                id: crypto.randomUUID(),
                parentId: entry.id,
                timestamp: entry.timestamp,
                customType: "ling.desktop-reference",
                data: { messageId, nativeId: entry.id },
              }),
            ]
          : [JSON.stringify(entry)];
      }
      return entry.type === "custom" ||
        entry.type === "custom_message" ||
        entry.type === "compaction"
        ? [JSON.stringify(entry)]
        : [];
    })
    .join("\n");
}
