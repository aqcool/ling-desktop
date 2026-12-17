import {
  backgroundBashOutputResultSchema,
  v4BackgroundBashOutputParamsSchema,
  type BackgroundBashOutputResult,
} from "@ling/shared/ling-protocol-v4";
import { extractMarkdownArtifactImageRefs, type LingWorkspaceRef } from "@ling/shared";
import type {
  AttachmentRef,
  V4ConversationAttachmentStatParams,
  ConversationRowTarget,
  V4AttachmentBeginResult,
  V4AttachmentChunkResult,
  V4AttachmentCommitResult,
  V4AttachmentPreviewSourceResult,
  V4AttachmentReadResult,
  V4ConversationAttachmentReadResult,
  V4ConversationAttachmentStatResult,
  V4ConversationFileChangesResult,
  V4ConversationFileRewindPreviewResult,
} from "@ling/shared/ling-protocol-v4";
import {
  PROTOCOL_V4_LIMITS,
  LING_ATTACHMENT_FAULT_CODES,
  LingAttachmentFaultError,
  v4AttachmentAbortParamsSchema,
  v4AttachmentBeginParamsSchema,
  v4AttachmentChunkParamsSchema,
  v4AttachmentCommitParamsSchema,
  v4AttachmentPreviewSourceParamsSchema,
  v4AttachmentPreviewSourceResultSchema,
  v4AttachmentReadParamsSchema,
  v4ConversationAttachmentReadParamsSchema,
  v4ConversationAttachmentReadResultSchema,
  v4ConversationAttachmentStatParamsSchema,
  v4ConversationAttachmentStatResultSchema,
  v4ConversationFileChangesParamsSchema,
  v4ConversationFileRewindPreviewParamsSchema,
} from "@ling/shared/ling-protocol-v4";
import { ConversationTopicPublisher } from "./conversation-topic-publisher.js";
import { GatewayState } from "./gateway-state.js";
import { hasLiveConversation } from "./gateway-sequence.js";
import { ensureColdReadyPublisher, hydratePublisher } from "./gateway-hydration.js";
import {
  toRuntimeTurnId,
  toShareStatFault,
  artifactRefBelongsToSession,
} from "./gateway-shared.js";

function queryPublisher(
  state: GatewayState,
  { sessionId, workspace }: { sessionId: string; workspace?: LingWorkspaceRef },
) {
  return (
    state.readyFlights.get(sessionId) ??
    (state.host.sessionExists(sessionId)
      ? hydratePublisher(state, sessionId)
      : ensureColdReadyPublisher(state, sessionId, undefined, workspace))
  );
}

export async function fileChanges(
  gatewayState: GatewayState,
  rawParams: unknown,
): Promise<V4ConversationFileChangesResult> {
  const params = v4ConversationFileChangesParamsSchema.parse(rawParams);
  if (!gatewayState.host.getConversationFileChanges) {
    throw new Error("fault.fileChanges.unsupported");
  }
  const existingReady = gatewayState.readyFlights.get(params.sessionId);
  const publisher = existingReady
    ? await existingReady
    : !hasLiveConversation(gatewayState, params.sessionId)
      ? await ensureColdReadyPublisher(gatewayState, params.sessionId, undefined, params.workspace)
      : await hydratePublisher(gatewayState, params.sessionId);
  const resolution = resolveQueryRowTarget(publisher, params, "fileChanges");
  const messageIds = resolution.messageIds ?? [];
  const targetTurnId = toRuntimeTurnId(resolution.row.turnId);
  return gatewayState.host.getConversationFileChanges(
    params.sessionId,
    params.target.rowId,
    messageIds,
    targetTurnId,
  );
}

export async function backgroundBashOutput(
  gatewayState: GatewayState,
  rawParams: unknown,
): Promise<BackgroundBashOutputResult> {
  const { sessionId, workId } = v4BackgroundBashOutputParamsSchema.parse(rawParams);
  // 观察查询不能 hydrate/恢复冷会话；任务由现有 runtime 授权。
  if (!gatewayState.host.readBackgroundBashOutput) return { kind: "unsupported", workId };
  return backgroundBashOutputResultSchema.parse(
    await gatewayState.host.readBackgroundBashOutput(sessionId, workId),
  );
}

export async function fileRewindPreview(
  gatewayState: GatewayState,
  rawParams: unknown,
): Promise<V4ConversationFileRewindPreviewResult> {
  const params = v4ConversationFileRewindPreviewParamsSchema.parse(rawParams);
  if (!gatewayState.host.previewConversationFileRewind) {
    throw new Error("fault.fileRewindPreview.unsupported");
  }
  const publisher = await queryPublisher(gatewayState, params);
  const resolution = resolveQueryRowTarget(publisher, params, "fileRewindPreview");
  const messageIds = resolution.messageIds ?? [];
  const targetTurnId = toRuntimeTurnId(resolution.row.turnId);
  return gatewayState.host.previewConversationFileRewind(
    params.sessionId,
    params.target.rowId,
    messageIds,
    targetTurnId,
  );
}

export function resolveQueryRowTarget(
  publisher: ConversationTopicPublisher,
  params: {
    target: ConversationRowTarget;
    baseRevision: number;
    baseLogEpoch: string;
  },
  action: "fileChanges" | "fileRewindPreview",
): Extract<ReturnType<ConversationTopicPublisher["resolveRowActionTarget"]>, { ok: true }> {
  const snapshot = publisher.getSnapshot();
  if (params.baseLogEpoch !== snapshot.logEpoch) throw new Error("proto.staleLogEpoch");
  if (params.baseRevision !== snapshot.revision) throw new Error("proto.staleRevision");
  const resolution = publisher.resolveRowActionTarget(params.target, action);
  if (!resolution.ok) throw new Error(resolution.reasonCode);
  return resolution;
}

export async function attachmentBegin(
  gatewayState: GatewayState,
  rawParams: unknown,
): Promise<V4AttachmentBeginResult> {
  const params = v4AttachmentBeginParamsSchema.parse(rawParams);
  if (!gatewayState.host.putSessionAttachment) {
    throw new Error("fault.attachment.putUnsupported");
  }
  if (!gatewayState.host.sessionExists(params.sessionId)) {
    await gatewayState.coldResume.ensureResumed(params.sessionId, undefined, params.workspace);
  }
  return gatewayState.attachmentUploads.begin(params);
}

export async function attachmentChunk(
  gatewayState: GatewayState,
  rawParams: unknown,
): Promise<V4AttachmentChunkResult> {
  return gatewayState.attachmentUploads.chunk(v4AttachmentChunkParamsSchema.parse(rawParams));
}

export function attachmentCommit(
  gatewayState: GatewayState,
  rawParams: unknown,
): Promise<V4AttachmentCommitResult> {
  return gatewayState.attachmentUploads.commit(v4AttachmentCommitParamsSchema.parse(rawParams));
}

export async function attachmentAbort(
  gatewayState: GatewayState,
  rawParams: unknown,
): Promise<void> {
  await gatewayState.attachmentUploads.abort(v4AttachmentAbortParamsSchema.parse(rawParams));
}

export async function attachmentRead(
  gatewayState: GatewayState,
  rawParams: unknown,
): Promise<V4AttachmentReadResult> {
  const params = v4AttachmentReadParamsSchema.parse(rawParams);
  if (!gatewayState.host.readSessionAttachment) {
    throw new Error("fault.attachment.readUnsupported");
  }
  const publisher = await queryPublisher(gatewayState, params);
  const resolution = resolveReadableMediaAttachment(
    publisher,
    params.sessionId,
    params.ref,
    params.target,
    params.attachmentIndex,
  );
  if (!resolution) {
    // renderer 传来的 ref 不能直接成为文件路径；必须先由当前 session
    // 的权威 user row 证明归属，避免跨 session 或任意路径读取。
    throw new Error("fault.attachment.previewRefNotAuthorized");
  }

  const payload = await readAttachmentPayload(
    gatewayState,
    params.sessionId,
    params.ref,
    resolution.attachment.mime,
    resolution.messageId,
    resolution.attachmentIndex,
  );
  if (params.offset > payload.bytes.byteLength) {
    throw new Error("fault.attachment.previewRangeInvalid");
  }
  const end = Math.min(payload.bytes.byteLength, params.offset + params.limit);
  const chunk = payload.bytes.subarray(params.offset, end);
  return {
    dataBase64: Buffer.from(chunk).toString("base64"),
    mediaType: payload.mediaType,
    totalBytes: payload.bytes.byteLength,
    nextOffset: end < payload.bytes.byteLength ? end : null,
  };
}

async function authorizeSharedAttachment(
  gatewayState: GatewayState,
  params: V4ConversationAttachmentStatParams,
  fault: "shareReadNotAuthorized" | "shareStatNotAuthorized",
) {
  const publisher = await queryPublisher(gatewayState, params);
  const row = publisher
    .getSnapshot()
    .rows.window.find(
      (candidate) =>
        candidate.rowId === params.target.rowId && candidate.entityId === params.target.entityId,
    );
  const attachment =
    row?.kind === "userInput" ? row.attachments?.[params.attachmentIndex] : undefined;
  if (!attachment || (attachment.ref !== params.ref && attachment.previewRef !== params.ref)) {
    throw new LingAttachmentFaultError(LING_ATTACHMENT_FAULT_CODES[fault]);
  }
  return { attachment, messageId: publisher.getMessageIdForRow(params.target.rowId) ?? undefined };
}

export async function conversationAttachmentRead(
  gatewayState: GatewayState,
  rawParams: unknown,
): Promise<V4ConversationAttachmentReadResult> {
  const params = v4ConversationAttachmentReadParamsSchema.parse(rawParams);
  if (!gatewayState.host.readSessionAttachment) {
    throw new LingAttachmentFaultError(LING_ATTACHMENT_FAULT_CODES.readUnsupported);
  }
  const { attachment, messageId } = await authorizeSharedAttachment(
    gatewayState,
    params,
    "shareReadNotAuthorized",
  );
  let payload: { bytes: Uint8Array; mediaType: string };
  try {
    payload = await readAttachmentPayload(
      gatewayState,
      params.sessionId,
      params.ref,
      attachment.mime,
      messageId,
      params.attachmentIndex,
      true,
    );
  } catch (error) {
    throw toShareStatFault(error);
  }
  if (params.offset > payload.bytes.byteLength) {
    throw new Error("fault.attachment.previewRangeInvalid");
  }
  const end = Math.min(payload.bytes.byteLength, params.offset + params.limit);
  const chunk = payload.bytes.subarray(params.offset, end);
  return v4ConversationAttachmentReadResultSchema.parse({
    dataBase64: Buffer.from(chunk).toString("base64"),
    mediaType: payload.mediaType,
    totalBytes: payload.bytes.byteLength,
    nextOffset: end < payload.bytes.byteLength ? end : null,
  });
}

export async function conversationAttachmentStat(
  gatewayState: GatewayState,
  rawParams: unknown,
): Promise<V4ConversationAttachmentStatResult> {
  const params = v4ConversationAttachmentStatParamsSchema.parse(rawParams);
  if (!gatewayState.host.statSessionAttachment) {
    throw new LingAttachmentFaultError(LING_ATTACHMENT_FAULT_CODES.statUnsupported);
  }
  const { attachment, messageId } = await authorizeSharedAttachment(
    gatewayState,
    params,
    "shareStatNotAuthorized",
  );
  let result: { totalBytes: number; mediaType: string; mtimeMs?: number };
  try {
    result = await gatewayState.host.statSessionAttachment(params.sessionId, {
      ref: params.ref,
      mime: attachment.mime,
      ...(messageId ? { messageId } : {}),
      attachmentIndex: params.attachmentIndex,
    });
  } catch (error) {
    // 「附件确实不在了」是 share 预检唯一能确定判定为跳过的分类，必须以稳定码上抛；
    // 否则 service 只能猜错误文本。
    throw toShareStatFault(error);
  }
  // stat 结果曾被 30MiB 的 schema 上限卡住，超大附件在这里抛 ZodError，
  // 于是 share 预检把「已知容量超限」这个确定阻断降级成 deferred 并静默丢内容。
  // 上限放宽后仍需要一个显式出口：真的超过协议可表达范围时给出稳定码。
  if (result.totalBytes > PROTOCOL_V4_LIMITS.attachmentStatMaxBytes) {
    throw new LingAttachmentFaultError(LING_ATTACHMENT_FAULT_CODES.shareStatTooLarge);
  }
  return v4ConversationAttachmentStatResultSchema.parse(result);
}

export async function attachmentPreviewSource(
  gatewayState: GatewayState,
  rawParams: unknown,
): Promise<V4AttachmentPreviewSourceResult> {
  const params = v4AttachmentPreviewSourceParamsSchema.parse(rawParams);
  const publisher = await queryPublisher(gatewayState, params);
  const resolution = resolveReadableMediaAttachment(
    publisher,
    params.sessionId,
    params.ref,
    params.target,
    params.attachmentIndex,
  );
  if (!resolution) {
    throw new Error("fault.attachment.previewRefNotAuthorized");
  }
  if (
    params.clientMode !== "desktop-continuous" ||
    !resolution.attachment.mime.startsWith("video/") ||
    !gatewayState.host.resolveSessionAttachmentPreviewSource
  ) {
    return { kind: "chunked" };
  }
  const result = await gatewayState.host.resolveSessionAttachmentPreviewSource(params.sessionId, {
    ref: params.ref,
    mime: resolution.attachment.mime,
    ...(resolution.messageId ? { messageId: resolution.messageId } : {}),
    ...(resolution.attachmentIndex !== undefined
      ? { attachmentIndex: resolution.attachmentIndex }
      : {}),
  });
  return v4AttachmentPreviewSourceResultSchema.parse(result);
}

export function resolveReadableMediaAttachment(
  publisher: ConversationTopicPublisher,
  sessionId: string,
  ref: string,
  target?: { rowId: number; entityId: string },
  attachmentIndex?: number,
): { attachment: AttachmentRef; messageId?: string; attachmentIndex?: number } | null {
  const isPreviewable = (attachment: AttachmentRef) => {
    const mime = attachment.mime.split(";", 1)[0]?.trim().toLowerCase() ?? "";
    // 根因：原预览仅放行图片、视频和 PDF，文本附件即使归属当前行也被拒绝。
    // 文本只开放既有材料标记，后续仍须通过权威行、附件索引和 ref 的归属校验。
    return (
      mime.startsWith("image/") ||
      mime.startsWith("video/") ||
      mime === "application/pdf" ||
      (mime === "text/plain" &&
        (attachment.sourceKind === "topic-history" || attachment.sourceKind === "clipboard-text"))
    );
  };
  const matchesRef = (attachment: AttachmentRef) =>
    attachment.ref === ref || attachment.previewRef === ref;
  if (target && attachmentIndex !== undefined) {
    const row = publisher
      .getSnapshot()
      .rows.window.find(
        (candidate) => candidate.rowId === target.rowId && candidate.entityId === target.entityId,
      );
    if (row?.kind !== "userInput") return null;
    const attachment = row.attachments?.[attachmentIndex];
    if (!attachment || !isPreviewable(attachment) || !matchesRef(attachment)) {
      return null;
    }
    // 热态 renderer 可能还持有 original ref，而 hydrate 后的权威 row 已补
    // previewRef；两者属于同一个 row/index，授权不能因投影时序不同而误判为跨行读取。
    const messageId = publisher.getMessageIdForRow(row.rowId);
    return {
      attachment,
      attachmentIndex,
      ...(messageId ? { messageId } : {}),
    };
  }

  // 旧 renderer 没有 row target，无法按消息定位持久 artifact；一旦
  // previewRef 存在就只能授权该 durable ref，不能重新放行可变的原始路径。
  for (const row of publisher.getSnapshot().rows.window) {
    if (row.kind === "userInput") {
      for (const attachment of row.attachments ?? []) {
        if (!isPreviewable(attachment)) continue;
        if ((attachment.previewRef ?? attachment.ref) === ref) return { attachment };
      }
    }
    if (
      row.kind === "assistantText" &&
      artifactRefBelongsToSession(ref, sessionId) &&
      extractMarkdownArtifactImageRefs(row.text).includes(ref)
    ) {
      // assistant Markdown 可以引用工具产出的 session artifact，
      // 但旧授权只查看 userInput.attachments，导致合法图片到 UI 后被 harden
      // 拦截。仍以当前 session 的权威投影做精确 ref 授权，绝不接受 renderer
      // 自报的任意 artifact/path。Markdown 是模型可控文本，所以 URI authority
      // 还必须与当前请求 session 精确匹配；仅“当前投影里出现过”不能证明它有权
      // 读取另一个 session 的 artifact。
      return {
        attachment: {
          ref,
          fileName: "assistant-image",
          mime: "image/*",
          bytes: 0,
        },
      };
    }
  }
  return null;
}

/**
 * 读取附件全部字节（带 TTL/容量缓存）。
 *
 * 注意语义：conversationAttachmentRead 的 offset/limit 是**切片**，不是流式读取——
 * 每个首次请求都会把整个附件物化进内存再切片，后续 chunk 命中同一份缓存。
 * 接入方不要把 chunk 协议当作「按需分段拉取」来规划超大文件；真正的 range 读取
 * 需要 host 侧 readBinaryFile 支持 offset（尚未实现）。
 */
export function readAttachmentPayload(
  gatewayState: GatewayState,
  sessionId: string,
  ref: string,
  mime: string,
  messageId?: string,
  attachmentIndex?: number,
  allowGeneric = false,
): Promise<{ bytes: Uint8Array; mediaType: string }> {
  const now = gatewayState.now();
  pruneBinaryReadCache(gatewayState, now);
  const key = `att\u0000${sessionId}\u0000${messageId ?? "legacy"}\u0000${attachmentIndex ?? -1}\u0000${ref}`;
  const cached = gatewayState.binaryReadCache.get(key);
  if (cached) {
    cached.accessedAt = now;
    return cached.payload;
  }

  // 预览读取曾复用上传的 20MiB 总量上限；video 使用已有全局输入上限，
  // image 和上传事务继续保持原边界。
  const maxBytes = allowGeneric
    ? PROTOCOL_V4_LIMITS.attachmentPreviewMaxBytes
    : mime.startsWith("video/")
      ? PROTOCOL_V4_LIMITS.attachmentPreviewMaxBytes
      : PROTOCOL_V4_LIMITS.attachmentMaxBytes;
  const payload = gatewayState.host.readSessionAttachment!(sessionId, {
    ref,
    mime,
    maxBytes,
    ...(messageId ? { messageId } : {}),
    ...(attachmentIndex !== undefined ? { attachmentIndex } : {}),
  })
    .then((result) => {
      const resultMime = result.mediaType.split(";", 1)[0]?.trim().toLowerCase() ?? "";
      if (
        !allowGeneric &&
        !resultMime.startsWith("image/") &&
        !resultMime.startsWith("video/") &&
        resultMime !== "application/pdf" &&
        !(
          resultMime === "text/plain" &&
          mime.split(";", 1)[0]?.trim().toLowerCase() === "text/plain"
        )
      ) {
        throw new LingAttachmentFaultError(LING_ATTACHMENT_FAULT_CODES.previewNotMedia);
      }
      if (result.bytes.byteLength > maxBytes) {
        throw new LingAttachmentFaultError(LING_ATTACHMENT_FAULT_CODES.previewTooLarge);
      }
      const current = gatewayState.binaryReadCache.get(key);
      if (current) {
        current.bytes = result.bytes.byteLength;
        gatewayState.binaryReadCacheBytes += result.bytes.byteLength;
        pruneBinaryReadCache(gatewayState, gatewayState.now());
      }
      return result;
    })
    .catch((error) => {
      deleteBinaryReadCacheEntry(gatewayState, key);
      throw error;
    });
  gatewayState.binaryReadCache.set(key, { sessionId, accessedAt: now, bytes: null, payload });
  return payload;
}

export function pruneBinaryReadCache(gatewayState: GatewayState, now = gatewayState.now()): void {
  for (const [key, entry] of gatewayState.binaryReadCache) {
    if (now - entry.accessedAt > PROTOCOL_V4_LIMITS.attachmentReadCacheTtlMs) {
      deleteBinaryReadCacheEntry(gatewayState, key);
    }
  }
  if (gatewayState.binaryReadCacheBytes <= PROTOCOL_V4_LIMITS.attachmentReadCacheMaxBytes) return;
  const oldest = [...gatewayState.binaryReadCache.entries()]
    .filter(([, entry]) => entry.bytes !== null)
    .sort((left, right) => left[1].accessedAt - right[1].accessedAt);
  for (const [key] of oldest) {
    deleteBinaryReadCacheEntry(gatewayState, key);
    if (gatewayState.binaryReadCacheBytes <= PROTOCOL_V4_LIMITS.attachmentReadCacheMaxBytes) break;
  }
}

export function deleteBinaryReadCacheEntry(gatewayState: GatewayState, key: string): void {
  const entry = gatewayState.binaryReadCache.get(key);
  if (!entry) return;
  gatewayState.binaryReadCache.delete(key);
  gatewayState.binaryReadCacheBytes = Math.max(
    0,
    gatewayState.binaryReadCacheBytes - (entry.bytes ?? 0),
  );
}
