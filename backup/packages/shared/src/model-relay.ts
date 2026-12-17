import { z } from "zod";

/**
 * 客户端模型中继（Client Model Relay）共享契约。
 *
 * 适用于 Desktop、移动端等任意客户端在双向 RPC 隧道上暴露模型目录与推理能力：
 * - 目录快照仅包含脱敏元数据，严禁携带 API Key、OAuth 令牌、真实 baseUrl 或自定义请求头；
 * - 流式请求回传 Pi `AssistantMessageEvent` 或归一化错误，不回传上游原始错误正文。
 */
export const CLIENT_MODEL_RELAY_CHANNEL_NAME = "clientModelRelay";
export const LING_RPC_CLIENT_CAPABILITIES_HEADER = "x-ling-client-capabilities";
export const LING_CLIENT_CAPABILITY_MODEL_RELAY = "model-relay";

export const LOCAL_MODEL_RELAY_UNAVAILABLE_ERROR_CODE = "local_model_relay_unavailable";
export const MODEL_RELAY_PLACEHOLDER_BASE_URL = "https://client-relay.invalid";

export const modelRelayApiTypeSchema = z.enum([
  "anthropic-messages",
  "openai-chat-completions",
  "openai-responses",
]);
export type ModelRelayApiType = z.infer<typeof modelRelayApiTypeSchema>;

export const modelRelayModelDescriptorSchema = z
  .object({
    id: z.string().min(1),
    displayName: z.string().min(1).optional(),
    contextWindow: z.number().int().positive(),
    maxOutputTokens: z.number().int().positive(),
    supportsImage: z.boolean().default(false),
    supportsMidConversationSystem: z.boolean().optional(),
    reasoningLevels: z.array(z.string().min(1)).optional(),
  })
  .strict();
export type ModelRelayModelDescriptor = z.infer<typeof modelRelayModelDescriptorSchema>;

export const modelRelayProviderDescriptorSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    enabled: z.boolean().default(true),
    apiType: modelRelayApiTypeSchema,
    models: z.array(modelRelayModelDescriptorSchema),
  })
  .strict();
export type ModelRelayProviderDescriptor = z.infer<typeof modelRelayProviderDescriptorSchema>;

export const modelRelayCatalogSnapshotSchema = z
  .object({
    revision: z.string().min(1),
    providers: z.array(modelRelayProviderDescriptorSchema),
  })
  .strict();
export type ModelRelayCatalogSnapshot = z.infer<typeof modelRelayCatalogSnapshotSchema>;

export const modelRelaySyncCatalogParamsSchema = z
  .object({
    catalog: modelRelayCatalogSnapshotSchema.nullable(),
  })
  .strict();
export type ModelRelaySyncCatalogParams = z.infer<typeof modelRelaySyncCatalogParamsSchema>;

export const modelRelayStreamRequestSchema = z
  .object({
    requestId: z.string().min(1),
    sessionId: z.string().min(1).optional(),
    workspaceIdentity: z.string().min(1).optional(),
    providerId: z.string().min(1),
    modelId: z.string().min(1),
    reasoningLevel: z.string().min(1).optional(),
    maxTokens: z.number().int().positive().optional(),
    cacheRetention: z.enum(["none", "short", "long"]).optional(),
    context: z
      .object({
        systemPrompt: z.string().optional(),
        messages: z.array(z.unknown()),
        tools: z.array(z.unknown()).optional(),
      })
      .strict(),
  })
  .strict();
export type ModelRelayStreamRequest = z.infer<typeof modelRelayStreamRequestSchema>;

export const modelRelayStreamStartResultSchema = z
  .object({
    accepted: z.literal(true),
  })
  .strict();
export type ModelRelayStreamStartResult = z.infer<typeof modelRelayStreamStartResultSchema>;

export const modelRelayStreamAbortParamsSchema = z
  .object({
    requestId: z.string().min(1),
  })
  .strict();
export type ModelRelayStreamAbortParams = z.infer<typeof modelRelayStreamAbortParamsSchema>;

export const modelRelayNormalizedErrorSchema = z
  .object({
    code: z.string().min(1).optional(),
    message: z.string().min(1),
    statusCode: z.number().int().positive().optional(),
    retryAfterMs: z.number().int().nonnegative().optional(),
    retryable: z.boolean().optional(),
  })
  .strict();
export type ModelRelayNormalizedError = z.infer<typeof modelRelayNormalizedErrorSchema>;

export const modelRelayStreamEventSchema = z.discriminatedUnion("kind", [
  z
    .object({
      requestId: z.string().min(1),
      kind: z.literal("event"),
      event: z.unknown(),
    })
    .strict(),
  z
    .object({
      requestId: z.string().min(1),
      kind: z.literal("end"),
    })
    .strict(),
  z
    .object({
      requestId: z.string().min(1),
      kind: z.literal("error"),
      error: modelRelayNormalizedErrorSchema,
    })
    .strict(),
]);
export type ModelRelayStreamEvent = z.infer<typeof modelRelayStreamEventSchema>;

export function parseClientCapabilitiesHeader(raw: string | undefined | null): Set<string> {
  if (!raw) return new Set();
  return new Set(
    raw
      .split(",")
      .map((item) => item.trim().toLowerCase())
      .filter((item) => item.length > 0),
  );
}
