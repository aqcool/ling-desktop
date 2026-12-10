import { orderedAssistantItems } from "./transform.js";
import { ModelErrorCode, markUnparsedToolInput } from "@zcode/contracts";
import { AiSdkModelAdapterError } from "./errors.js";
import type {
  Api,
  AssistantMessage,
  AssistantMessageEvent,
  Message,
  Model,
  UserMessage,
} from "@earendil-works/pi-ai";
import type {
  ModelEvent,
  ModelInputFormat,
  ModelInputMessage as InputMessage,
} from "@zcode/contracts";
import { z } from "zod";
export const cost = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
const asArguments = (value: unknown) => z.record(z.string(), z.json()).parse(value);

export function assistant(model: Model<Api>): AssistantMessage {
  return {
    role: "assistant",
    api: model.api,
    provider: model.provider,
    model: model.id,
    timestamp: Date.now(),
    content: [],
    stopReason: "stop",
    usage: { ...cost, totalTokens: 0, cost: { ...cost, total: 0 } },
  };
}

function contentOf(
  message: InputMessage,
  format?: ModelInputFormat,
): Exclude<UserMessage["content"], string> {
  if (typeof message.content === "string") return [{ type: "text", text: message.content }];
  const content: Exclude<UserMessage["content"], string> = [];
  for (const block of message.content) {
    if (block.type === "text") content.push({ type: "text", text: block.text });
    if (
      format &&
      (block.type === "video" || block.type === "image" || (block.type === "file" && block.dataUrl))
    ) {
      const supported =
        block.type === "video"
          ? format.supportsVideo
          : block.type === "image"
            ? format.supportsImage
            : block.mediaType === "application/pdf"
              ? format.supportsPdf
              : block.mediaType.startsWith("audio/") && format.supportsAudio;
      if (!supported) {
        content.push({ type: "text", text: "[Model does not support " + block.type + " input]" });
        continue;
      }
      if (block.dataUrl) {
        content.push({
          type: "image",
          mimeType: block.mediaType,
          data: block.dataUrl.slice(block.dataUrl.indexOf(",") + 1),
        });
        continue;
      }
    }
    if (block.type === "image")
      content.push({
        type: "image",
        mimeType: block.mediaType,
        data: block.dataUrl.slice(block.dataUrl.indexOf(",") + 1),
      });
    if (block.type === "file" || block.type === "video" || block.type === "resource_link") {
      if (block.type === "file" && block.text) content.push({ type: "text", text: block.text });
      else if (block.type === "resource_link" || (block.type === "file" && block.uri))
        content.push({ type: "text", text: block.uri! });
      else throw new Error("Pi cannot send this attachment format: " + block.mediaType);
    }
  }
  return content;
}

const redactedThinking = z.object({ redactedData: z.string().min(1) });
const anthropicSignature = z.object({ signature: z.string().min(1) });
const openAIReasoning = z.object({
  itemId: z.string().min(1),
  reasoningEncryptedContent: z.string().min(1),
});
function toolName(name: unknown, id: unknown, api: Api) {
  if (typeof name !== "string" || typeof id !== "string" || !id.trim())
    throw new AiSdkModelAdapterError(
      ModelErrorCode.InvalidModelRequest,
      "Tool model messages require toolCallId and toolName",
    );
  return name || (api === "anthropic-messages" ? "" : "empty_tool_name");
}

export function transcript(
  messages: InputMessage[],
  model: Model<Api>,
  format?: ModelInputFormat,
): Message[] {
  const result: Message[] = [];
  const deferred: Message[] = [];
  for (const message of messages) {
    if (message.role !== "tool" && deferred.length) result.push(...deferred.splice(0));
    const timestamp = Date.now();
    if (message.role === "assistant") {
      const previous = assistant(model);
      const blocks =
        typeof message.content === "string"
          ? [{ type: "text" as const, text: message.content }]
          : message.content;
      const items = orderedAssistantItems(blocks, message.toolCalls) ?? [
        ...blocks.map((block) => ({ kind: "content" as const, block })),
        ...(message.toolCalls ?? []).map((call) => ({ kind: "tool" as const, call })),
      ];
      const summaries = new Map<string, string[]>();
      for (const item of items) {
        if (item.kind === "tool") {
          const { call } = item;
          previous.content.push({
            type: "toolCall",
            id: call.id,
            name: toolName(call.name, call.id, model.api),
            arguments: asArguments(call.input),
          });
          previous.stopReason = "toolUse";
          continue;
        }
        const { block } = item;
        if (block.type === "text" && block.text)
          previous.content.push({ type: "text", text: block.text });
        if (block.type === "reasoning") {
          if (model.api === "anthropic-messages") {
            // Pi 以 redacted 标记区分不透明思考块和普通签名，回放不可丢弃或显示密文。
            const redacted = redactedThinking.safeParse(block.providerOptions?.anthropic);
            if (redacted.success) {
              previous.content.push({
                type: "thinking",
                thinking: "[Reasoning redacted]",
                redacted: true,
                thinkingSignature: redacted.data.redactedData,
              });
              continue;
            }
            const meta = anthropicSignature.safeParse(block.providerOptions?.anthropic);
            if (meta.success)
              previous.content.push({
                type: "thinking",
                thinking: block.text,
                thinkingSignature: meta.data.signature,
              });
          } else if (model.api === "openai-responses") {
            const meta = openAIReasoning.safeParse(block.providerOptions?.openai);
            const id = z.object({ itemId: z.string() }).safeParse(block.providerOptions?.openai);
            if (!id.success) continue;
            const parts = summaries.get(id.data.itemId) ?? [];
            if (block.text) parts.push(block.text);
            summaries.set(id.data.itemId, parts);
            if (meta.success)
              previous.content.push({
                type: "thinking",
                thinking: parts.join("\n"),
                thinkingSignature: JSON.stringify({
                  type: "reasoning",
                  id: meta.data.itemId,
                  encrypted_content: meta.data.reasoningEncryptedContent,
                  summary: parts.map((text) => ({ type: "summary_text", text })),
                }),
              });
          }
        }
      }
      if (model.api === "openai-responses") {
        while (previous.content.at(-1)?.type === "thinking") previous.content.pop();
      }
      result.push(previous);
    } else if (message.role === "tool") {
      let content = contentOf(message, format);
      if (format) {
        const media = content.filter(
          (b) =>
            b.type === "image" &&
            (model.api === "openai-completions" || !b.mimeType.startsWith("image/")),
        );
        if (media.length) {
          content = content.filter((b) => !media.includes(b));
          deferred.push({
            role: "user",
            timestamp,
            content: [
              { type: "text", text: "Tool result media from " + message.toolName + ":" },
              ...media,
            ],
          });
        }
      }
      result.push({
        role: "toolResult",
        toolName: toolName(message.toolName, message.toolCallId, model.api),
        toolCallId: message.toolCallId!,
        content,
        isError: !!message.isError,
        timestamp,
      });
    } else if (message.role === "user") {
      // OpenAI 兼容网关按字符串识别分叉提示，单一纯文本块不能无条件转为多模态数组。
      const blocks = contentOf(message, format);
      if (format && (!blocks.length || blocks.every((b) => b.type === "text" && !b.text.trim())))
        blocks.splice(0, blocks.length, { type: "text", text: "(no content)" });
      const content =
        model.api === "openai-completions" && blocks.length === 1 && blocks[0]?.type === "text"
          ? blocks[0].text
          : blocks;
      result.push({ role: "user", content, timestamp });
    } else if (message.role === "system") {
      result.push({
        role: "system",
        content: contentOf(message, format).flatMap((b) => (b.type === "text" ? [b] : [])),
        timestamp,
      });
    }
  }
  result.push(...deferred);
  if (format && model.api !== "openai-responses" && result[0]?.role === "system") {
    const split = result.findIndex((m) => m.role !== "system");
    const count = split < 0 ? result.length : split;
    const content = result
      .slice(0, count)
      .flatMap((m) => (m.role === "system" && typeof m.content !== "string" ? m.content : []));
    result.splice(0, count, {
      role: "system",
      content: model.api === "anthropic-messages" ? content : content.map((b) => b.text).join(""),
      timestamp: result[0].timestamp,
    });
  }
  return result;
}

export function endpoint(api: Api, url: string) {
  const base = new URL(url);
  base.pathname = base.pathname.replace(/\/+$/, "");
  if (api === "anthropic-messages") base.pathname = base.pathname.replace(/\/v1$/i, "");
  return base.href.replace(/\/$/, "");
}

const responseItem = z.object({
  type: z.literal("reasoning"),
  id: z.string().min(1),
  encrypted_content: z.string().min(1),
});

function reasoningMetadata(
  api: Api,
  signature?: string,
): Record<string, Record<string, string>> | undefined {
  if (!signature) return;
  if (api === "anthropic-messages") return { anthropic: { signature } };
  if (api !== "openai-responses") return;
  const item = responseItem.safeParse(JSON.parse(signature));
  if (item.success)
    return {
      openai: { itemId: item.data.id, reasoningEncryptedContent: item.data.encrypted_content },
    };
}

export function desktopModelEvent(
  api: Api,
  event: Exclude<AssistantMessageEvent, { type: "error" | "done" }>,
): ModelEvent | undefined {
  const id = "contentIndex" in event ? String(event.contentIndex) : "";
  switch (event.type) {
    case "start":
      return { type: "start" };
    case "text_start":
    case "text_end":
      return { type: event.type, id };
    case "text_delta":
      return { type: event.type, id, text: event.delta };
    case "thinking_start":
      return { type: "reasoning_start", id };
    case "thinking_delta":
      return { type: "reasoning_delta", id, text: event.delta };
    case "thinking_end": {
      const part = event.partial.content[event.contentIndex];
      const signature = part?.type === "thinking" ? part.thinkingSignature : undefined;
      if (api === "anthropic-messages" && part?.type === "thinking" && part.redacted && signature)
        return {
          type: "reasoning_end",
          id,
          providerMetadata: { anthropic: { redactedData: signature } },
        };
      return { type: "reasoning_end", id, providerMetadata: reasoningMetadata(api, signature) };
    }
    case "toolcall_end":
      return {
        type: "tool_call",
        toolCall: {
          id: event.toolCall.id,
          name: event.toolCall.name,
          input: event.toolCall.argumentsError
            ? markUnparsedToolInput(event.toolCall.argumentsError)
            : event.toolCall.arguments,
          blockIndex: event.contentIndex,
        },
      };
  }
}

export function piFinish(event: Extract<AssistantMessageEvent, { type: "done" }>) {
  const u = event.message.usage;
  const finish: ModelEvent = {
    type: "finish",
    finishReason:
      event.reason === "toolUse" ? "tool-calls" : event.reason === "length" ? "length" : "stop",
    usage: {
      inputTokens: u.input + u.cacheRead + u.cacheWrite,
      outputTokens: u.output,
      totalTokens: u.totalTokens,
      cacheReadTokens: u.cacheRead,
      cacheWriteTokens: u.cacheWrite,
    },
  };
  return finish;
}
