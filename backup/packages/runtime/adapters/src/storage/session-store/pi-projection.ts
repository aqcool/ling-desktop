import { createHash } from "node:crypto";
import type {
  SessionManager,
  SessionEntry,
  SessionMessageEntry,
} from "@earendil-works/pi-coding-agent";
import {
  assistantBlockParts,
  isAssistantBlockPart,
  sortByCompleteIndex,
  type MessageInfo,
  type MessagePart,
  type MessageWithParts,
} from "@ling/contracts";
import { getConversationMessageProjectionPolicy } from "@ling/shared";
import { z } from "zod";

export const hash = (text: string) => createHash("sha256").update(text).digest("hex");
const projection = "ling.message.v1";
type Metadata = {
  record: MessageWithParts;
  fingerprint: string;
  native?: string;
  inlineBlocks?: number[];
  intentText?: ("inputIntent" | "conversationInputIntent")[];
  results: string[];
};
export function isRecord(
  entry: SessionEntry,
): entry is Extract<SessionEntry, { type: "custom" }> & { data: Metadata } {
  return entry.type === "custom" && entry.customType === projection;
}

// 正文只放在 Pi 原生块里，custom 保留 V4 锚点、附件、工具状态和桌面特有的时间线。
export type NativeMessage = SessionMessageEntry["message"];
type Assistant = Extract<NativeMessage, { role: "assistant" }>;
export function append(
  manager: SessionManager,
  source: MessageWithParts,
  api: string,
  live: NativeMessage[],
  beforeAssistant: Map<NativeMessage, ExtensionEntry[]>,
  compactions: Extract<SessionEntry, { type: "compaction" }>[],
  byDesktopId: ReadonlyMap<string, SessionMessageEntry>,
  keptIds: Map<string, string>,
  hasNativeRun: boolean,
) {
  const record = structuredClone(source);
  const { info, parts } = record;
  const data: Metadata = { record, fingerprint: hash(JSON.stringify(source)), results: [] };
  const policy = getConversationMessageProjectionPolicy(source);
  const timestamp = info.time.created;
  const text = (part: { text: string }) => {
    const value = part.text;
    part.text = "";
    return value;
  };
  const boundary = parts.find((p) => p.type === "compaction")?.compactBoundary;
  if (info.role === "user" && info.semantics?.kind === "compact_summary" && boundary) {
    const summary = info.summary?.body;
    if (!summary?.trim()) throw new Error("Missing Pi compaction summary");
    const segment = boundary.preservedSegment;
    let firstKept: string | undefined;
    if (segment) {
      const path = manager.getBranch().filter(isRecord);
      const start = path.findIndex((e) => e.data.record.info.id === segment.headMessageId);
      const end = path.findIndex((e) => e.data.record.info.id === segment.tailMessageId);
      if (start < 0 || end < start) throw new Error("Invalid Pi compaction boundary");
      firstKept = path.slice(start, end + 1).find((e) => e.data.native)?.data.native;
    }
    const native = compactions.find((entry) => entry.summary === summary);
    if (native) compactions.splice(compactions.indexOf(native), 1);
    const nativeBoundary = native?.firstKeptEntryId;
    const retained = nativeBoundary
      ? (keptIds.get(nativeBoundary) ??
        (manager.getEntry(nativeBoundary) ? nativeBoundary : undefined))
      : undefined;
    manager.appendCompaction(
      summary,
      retained ?? firstKept ?? null,
      boundary.preCompactTokenCount,
      native?.details,
      native?.fromHook,
      native?.usage,
    );
  } else if (info.role === "user" && info.source === "fork") {
    const content = parts.flatMap((part) => (part.type === "text" ? [part.text] : [])).join("\n");
    if (content) manager.appendCustomMessageEntry("ling.fork", content, false);
  } else if (
    info.role === "user" &&
    (policy === "realUserInput" || info.source === "shared_context")
  ) {
    const content = parts.flatMap((p) =>
      p.type === "text" && !p.ignored ? [{ type: "text" as const, text: text(p) }] : [],
    );
    // 两种协议均会携带用户原文。相同内容引用原生首块，目标命令等不同的展示文本仍独立保留。
    for (const key of ["inputIntent", "conversationInputIntent"] as const) {
      const intent = info.metadata?.[key];
      if (
        intent &&
        typeof intent === "object" &&
        "text" in intent &&
        typeof intent.text === "string" &&
        intent.text === content[0]?.text
      ) {
        intent.text = "";
        (data.intentText ??= []).push(key);
      }
    }
    const entry = byDesktopId.get(info.id);
    const submitted =
      entry?.message.role === "user"
        ? entry.message
        : live.find((message) => message.role === "user");
    if (submitted) {
      const index = live.indexOf(submitted);
      if (index >= 0) live.splice(index, 1);
      data.native = manager.appendMessage(submitted);
      if (entry) keptIds.set(entry.id, data.native);
      // Pi 可展开 Skill 或改写输入。仅内容不同时保留用户实际提交的版本。
      return appendProjection(manager, source, data);
    }
    if (hasNativeRun) {
      // 扩展本地命令会产生桌面输入行，Pi 没有接收 user message。
      return void manager.appendCustomEntry(projection, {
        ...data,
        record: source,
        native: undefined,
      });
    }
    for (const part of parts)
      if (part.type === "file") content.push({ type: "text", text: part.filename ?? part.mime });
    data.native = manager.appendMessage({ role: "user", timestamp, content });
  } else if (
    info.role === "assistant" &&
    (policy === "visibleAssistant" || info.semantics?.kind === "assistant_response")
  ) {
    const { input, output, cache, total } = info.tokens;
    const content: Assistant["content"] = [];
    for (const p of parts) {
      if (p.type === "text") content.push({ type: "text", text: text(p) });
      if (p.type === "reasoning") {
        // 从尚未发布的桌面块构造 Pi 历史时，不能丢掉签名或把加密内容作为可见文本。
        const meta = p.metadata?.anthropic;
        const block: Extract<Assistant["content"][number], { type: "thinking" }> = {
          type: "thinking",
          thinking: text(p),
        };
        if (api === "anthropic-messages" && meta && typeof meta === "object") {
          if ("redactedData" in meta && typeof meta.redactedData === "string") {
            block.redacted = true;
            block.thinkingSignature = meta.redactedData;
          } else if ("signature" in meta && typeof meta.signature === "string")
            block.thinkingSignature = meta.signature;
        }
        content.push(block);
      }
      if (p.type === "tool") {
        content.push({
          type: "toolCall",
          id: p.callID,
          name: p.tool,
          arguments: z.record(z.string(), z.json()).parse(p.state.input),
        });
        p.state.input = {};
      }
    }
    const cost = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: info.cost ?? 0 };
    const entry = byDesktopId.get(info.id);
    const actual =
      entry?.message.role === "assistant"
        ? entry.message
        : live.find(
            (m): m is Assistant =>
              m.role === "assistant" &&
              m.content.length === content.length &&
              m.content.every((block, i) => {
                const part = content[i];
                if (block.type === "text") return part?.type === "text" && part.text === block.text;
                if (block.type === "thinking")
                  return part?.type === "thinking" && part.thinking === block.thinking;
                return (
                  part?.type === "toolCall" &&
                  part.id === block.id &&
                  part.name === block.name &&
                  JSON.stringify(block.arguments) === JSON.stringify(part.arguments)
                );
              }),
          );
    if (actual) {
      const index = live.indexOf(actual);
      if (index >= 0) live.splice(index, 1);
      for (const entry of beforeAssistant.get(actual) ?? []) appendExtension(manager, entry);
      beforeAssistant.delete(actual);
    }
    data.native = manager.appendMessage(
      actual ?? {
        role: "assistant",
        timestamp,
        api,
        model: info.modelId ?? "unknown",
        provider: "desktop-" + (info.providerId ?? "unknown"),
        content,
        usage: {
          input,
          output,
          cacheRead: cache.read,
          cacheWrite: cache.write,
          totalTokens: total ?? input + output + cache.read + cache.write,
          cost,
        },
        stopReason: info.error
          ? "error"
          : content.some((p) => p.type === "toolCall")
            ? "toolUse"
            : "stop",
      },
    );
    if (entry) keptIds.set(entry.id, data.native);
    for (const p of parts) {
      if (p.type !== "tool" || (p.state.status !== "completed" && p.state.status !== "error"))
        continue;
      const output = p.state.status === "completed" ? p.state.output : p.state.error;
      if (p.state.status === "completed") p.state.output = "";
      else p.state.error = "";
      const actualResult = live.find(
        (m): m is Extract<NativeMessage, { role: "toolResult" }> =>
          m.role === "toolResult" &&
          m.toolCallId === p.callID &&
          m.content[0]?.type === "text" &&
          m.content[0].text === output,
      );
      data.results.push(
        manager.appendMessage(
          actualResult ?? {
            role: "toolResult",
            timestamp: p.state.time.end,
            toolCallId: p.callID,
            toolName: p.tool,
            isError: p.state.status === "error",
            content: [{ type: "text", text: output }],
          },
        ),
      );
    }
  }
  if (byDesktopId.has(info.id) && info.role === "assistant") {
    return appendProjection(manager, source, data);
  }
  manager.appendCustomEntry(projection, data);
}

// Skill 展开、媒体块或签名会改变个别原生块。只有无法从原生块还原的字段才保留展示值。
function appendProjection(manager: SessionManager, source: MessageWithParts, data: Metadata) {
  const blocks = nativeBlocks(manager, data);
  let i = 0;
  for (const [index, part] of source.parts.entries()) {
    const stored = data.record.parts[index]!;
    const block = blocks[i];
    if (
      part.type === "text" &&
      stored.type === "text" &&
      !(source.info.role === "user" && part.ignored)
    ) {
      if (block?.type !== "text" || block.text !== part.text) stored.text = part.text;
      else {
        i++;
        continue;
      }
    } else if (
      part.type === "reasoning" &&
      stored.type === "reasoning" &&
      source.info.role === "assistant"
    ) {
      if (block?.type !== "thinking" || block.thinking !== part.text) stored.text = part.text;
      else {
        i++;
        continue;
      }
    } else if (part.type === "tool" && stored.type === "tool" && source.info.role === "assistant") {
      if (
        block?.type !== "toolCall" ||
        block.id !== part.callID ||
        JSON.stringify(block.arguments) !== JSON.stringify(part.state.input)
      )
        stored.state.input = part.state.input;
      else {
        i++;
        continue;
      }
    } else continue;
    (data.inlineBlocks ??= []).push(i++);
  }
  manager.appendCustomEntry(projection, data);
}

function nativeBlocks(manager: SessionManager, data: Metadata) {
  if (!data.native) throw new Error("Missing Pi message reference");
  const entry = manager.getEntry(data.native);
  if (
    entry?.type !== "message" ||
    entry.message.role !== data.record.info.role ||
    !(Array.isArray(entry.message.content) || typeof entry.message.content === "string")
  )
    throw new Error("Invalid Pi message");
  return typeof entry.message.content === "string"
    ? [{ type: "text" as const, text: entry.message.content }]
    : entry.message.content;
}

export function decode(manager: SessionManager, data: Metadata) {
  const record = structuredClone(data.record);
  if (!data.native) return record;
  const blocks = nativeBlocks(manager, data);
  let i = 0,
    resultIndex = 0;
  for (const p of record.parts) {
    if (p.type === "text" && !(record.info.role === "user" && p.ignored)) {
      const block = blocks[i++];
      if (data.inlineBlocks?.includes(i - 1)) continue;
      if (block?.type !== "text") throw new Error("Invalid Pi text");
      p.text = block.text;
    } else if (record.info.role === "assistant" && p.type === "reasoning") {
      const block = blocks[i++];
      if (data.inlineBlocks?.includes(i - 1)) continue;
      if (block?.type !== "thinking") throw new Error("Invalid Pi reasoning");
      p.text = block.thinking;
    } else if (record.info.role === "assistant" && p.type === "tool") {
      const block = blocks[i++];
      if (!data.inlineBlocks?.includes(i - 1)) {
        if (block?.type !== "toolCall" || block.id !== p.callID)
          throw new Error("Invalid Pi tool call");
        p.state.input = block.arguments;
      }
      if (p.state.status !== "completed" && p.state.status !== "error") continue;
      const result = manager.getEntry(data.results[resultIndex++]!);
      if (
        result?.type !== "message" ||
        result.message.role !== "toolResult" ||
        result.message.toolCallId !== p.callID ||
        result.message.content[0]?.type !== "text"
      )
        throw new Error("Invalid Pi tool result");
      if (p.state.status === "completed") p.state.output = result.message.content[0].text;
      else p.state.error = result.message.content[0].text;
    }
  }
  for (const key of data.intentText ?? []) {
    const intent = record.info.metadata?.[key];
    const first = record.parts.find((p) => p.type === "text" && !p.ignored);
    if (!intent || typeof intent !== "object" || !("text" in intent) || first?.type !== "text")
      throw new Error("Invalid Pi intent reference");
    intent.text = first.text;
  }
  return record;
}

export type ExtensionEntry = Extract<SessionEntry, { type: "custom" | "custom_message" }>;

function isExtension(entry: SessionEntry): entry is ExtensionEntry {
  return (
    (entry.type === "custom" || entry.type === "custom_message") &&
    !entry.customType.startsWith("ling.")
  );
}

export function appendExtension(manager: SessionManager, entry: ExtensionEntry) {
  if (entry.customType.startsWith("ling.")) throw new Error("Reserved Pi extension entry");
  if (entry.type === "custom_message")
    manager.appendCustomMessageEntry(entry.customType, entry.content, entry.display, entry.details);
  else manager.appendCustomEntry(entry.customType, entry.data);
}

// 扩展状态紧跟所属消息投影，回退时必须一起选中，且不能越过下一条原生消息。
export function extensionTails(manager: SessionManager) {
  const tails = new Map<string, ExtensionEntry[]>();
  const owners = new Map<string, string>();
  for (const entry of manager.getEntries()) {
    if (!entry.parentId || !isExtension(entry)) continue;
    const owner = owners.get(entry.parentId) ?? entry.parentId;
    owners.set(entry.id, owner);
    const tail = tails.get(owner) ?? [];
    tail.push(entry);
    tails.set(owner, tail);
  }
  return tails;
}

// 回退后再次选择旧路径时复用原始签名、工具结果和压缩锚点。仅沿匹配的祖先向下查找。
export function selectPath(manager: SessionManager, active: MessageWithParts[]) {
  const fingerprints = active.map((m) => hash(JSON.stringify(m)));
  const path = manager.getBranch();
  const previous = path.filter(isRecord);
  let count = 0;
  while (count < active.length && previous[count]?.data.fingerprint === fingerprints[count])
    count++;
  let leaf = previous[count - 1]?.id;
  if (count < active.length && manager.getEntries().length > path.length) {
    const stack = manager.getTree().map((node) => ({ node, depth: 0 }));
    while (stack.length) {
      const { node, depth } = stack.pop()!;
      let next = depth;
      if (isRecord(node.entry)) {
        if (node.entry.data.fingerprint !== fingerprints[depth]) continue;
        if (++next > count) {
          count = next;
          leaf = node.entry.id;
        }
      }
      if (next < active.length)
        for (const child of node.children) stack.push({ node: child, depth: next });
    }
  }
  if (leaf !== previous.at(-1)?.id) {
    if (leaf) manager.branch(extensionTails(manager).get(leaf)?.at(-1)?.id ?? leaf);
    else manager.resetLeaf();
    // Pi 重开时默认选取最后一行，纯切换也需要持久化新叶子。
    if (count === active.length) manager.appendCustomEntry("ling.branch", manager.getSessionId());
  }
  return count;
}

export function orderAssistantBlockParts(info: MessageInfo, parts: MessagePart[]): MessagePart[] {
  if (info.role !== "assistant") return parts;
  // 块 part 只筛一次，判定和排序共用；有块缺合法序号时保持物理顺序。
  const blockParts = sortByCompleteIndex(assistantBlockParts(parts), (part) => part.blockIndex);
  if (!blockParts) return parts;
  let next = 0;
  return parts.map((part) => (isAssistantBlockPart(part) ? blockParts[next++]! : part));
}
