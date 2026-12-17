import {
  LOCAL_MODEL_RELAY_UNAVAILABLE_ERROR_CODE,
  MODEL_RELAY_PLACEHOLDER_BASE_URL,
} from "@ling/shared";
import { withPiAuthFetch } from "@ling/shared/node";
import {
  ReasoningRepairRequest,
  repairReasoningHistoryAfterRejection,
} from "./reasoning-history-normalization.js";
import { EmptyCompletionError } from "./empty-completion-retry.js";
import { toolSearchHeaders } from "./tool-search.js";
import { normalizeContext, type AssistantMessageEvent } from "@earendil-works/pi-ai";
import {
  openIsolatedModel,
  openPiModel,
  piReasoning,
  streamAdmittedRequest,
} from "./pi-model-runtime.js";
import {
  getCurrentModelInvocationContext,
  type ModelEvent,
  type ModelRelayPort,
  type ModelTextResult,
  type NativeModelRequest,
  type NativeModelConnection,
} from "@ling/contracts";
import type { ModelExecutionRequest } from "./model.js";
import type { ResolvedPiModel } from "./runner-runtime.js";
import { cost, desktopModelEvent, endpoint, transcript, piFinish } from "./pi-messages.js";
import { nativeTool, piTool } from "./tool-transform.js";

type PiRequest = ModelExecutionRequest & {
  providerOptions?: { anthropic?: { effort?: string; thinking?: unknown } };
};

const protocols = {
  anthropic: "anthropic-messages",
  openai: "openai-responses",
  "openai-compatible": "openai-completions",
} as const;

function adaptPayload(
  payload: unknown,
  connection: NativeModelConnection,
  input: PiRequest,
  binding: ResolvedPiModel,
) {
  if (!payload || typeof payload !== "object") throw new Error("Invalid Pi request");
  const schema = input.responseJsonSchema;
  const kind = connection.kind;
  // Pi 默认合并开头的系统指令。兼容服务按块做缓存，保留调用方声明的边界。
  const leading = [];
  for (const message of input.messages) {
    if (message.role !== "system") break;
    const text =
      typeof message.content === "string"
        ? message.content
        : message.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    leading.push({
      type: "text",
      text,
      ...(message.cacheControl ? { cache_control: message.cacheControl } : {}),
    });
  }
  if (kind === "anthropic") {
    const options = input.providerOptions?.anthropic;
    if (options?.thinking) Object.assign(payload, { thinking: options.thinking });
    if (options?.effort) Object.assign(payload, { output_config: { effort: options.effort } });
  }
  if (kind === "anthropic" && leading.length) Object.assign(payload, { system: leading });
  if (
    kind === "openai" &&
    leading.length > 1 &&
    "input" in payload &&
    Array.isArray(payload.input)
  ) {
    const rest = payload.input.filter(
      (item) => item.role !== "system" && item.role !== "developer",
    );
    payload.input = [...leading.map((b) => ({ role: "developer", content: b.text })), ...rest];
  }

  if ("tools" in payload && Array.isArray(payload.tools) && payload.tools.length) {
    if (connection.chatGptSubscription)
      for (const tool of payload.tools) if (tool.type === "function") tool.strict = false;
    if (kind === "anthropic") {
      Object.assign(payload, { tool_choice: { type: "auto" } });
      const contracts = new Map(input.tools?.map((tool) => [tool.name, tool]));
      for (const tool of payload.tools) {
        const contract = contracts.get(tool.name);
        delete tool.eager_input_streaming;
        if (contract)
          tool.input_schema = piTool(contract, {
            modelId: connection.modelId,
            providerKind: kind,
            requiresMfjsToolSchema: binding.properties.requiresMfjsToolSchema,
          }).parameters;
        if (input.toolSearchEnabled && contract?.deferLoading) tool.defer_loading = true;
        if (
          contract?.strict &&
          piTool(contract, { providerKind: kind, modelId: connection.modelId }).strict
        )
          tool.strict = true;
      }
    }
  }
  if (schema) {
    const format = { name: "response", strict: true, schema };
    if (kind === "openai")
      Object.assign(payload, { text: { format: { type: "json_schema", ...format } } });
    else if (kind === "anthropic")
      Object.assign(payload, {
        output_config: {
          ...("output_config" in payload && typeof payload.output_config === "object"
            ? payload.output_config
            : {}),
          format: { type: "json_schema", schema },
        },
      });
    else
      Object.assign(payload, {
        response_format: binding.supportsJsonSchemaOutput
          ? { type: "json_schema", json_schema: format }
          : { type: "json_object" },
      });
  }
  if (kind === "openai" && "input" in payload && Array.isArray(payload.input)) {
    if (connection.includeEncryptedReasoning || connection.chatGptSubscription)
      Object.assign(payload, { include: ["reasoning.encrypted_content"] });
    if (connection.chatGptSubscription) {
      const system = (m: { role: string }) => m.role === "system" || m.role === "developer";
      Object.assign(payload, {
        instructions: payload.input
          .filter(system)
          .map((m) => m.content)
          .join("\n\n"),
        input: payload.input.filter((m) => !system(m)),
      });
    }
  }
  if (!connection.piManaged && kind === "openai-compatible") {
    if ("max_completion_tokens" in payload) delete payload.max_completion_tokens;
    if ("max_tokens" in payload) delete payload.max_tokens;
  }
  const native = input.tools
    ?.filter((t) => t.providerNative)
    .map((t) =>
      nativeTool(t, {
        providerKind: kind,
        supportsNativeWebSearch: binding.properties.supportsNativeWebSearch,
      }),
    )
    .filter(Boolean);
  if (native?.length)
    Object.assign(payload, {
      tools: [
        ...("tools" in payload && Array.isArray(payload.tools) ? payload.tools : []),
        ...native,
      ],
    });
  if (!("messages" in payload) || !Array.isArray(payload.messages)) return;
  // Pi 的通用媒体块只声明图片，兼容网关要求视频和音频各自的原生字段。
  const results = new Map(
    input.messages.filter((m) => m.role === "tool").map((m) => [m.toolCallId, m]),
  );
  if (kind === "anthropic") {
    const users = input.messages.filter((message) => message.role === "user");
    let userIndex = 0;
    const combined = [];
    for (const message of payload.messages) {
      // Pi 不保留逐条消息的缓存边界，必须在相邻 user 消息合并前还原。
      if (
        message.role === "user" &&
        Array.isArray(message.content) &&
        !message.content.some((part: { type: string }) => part.type === "tool_result")
      ) {
        const cache = users[userIndex++]?.cacheControl;
        const last = message.content.at(-1);
        if (cache && last) last.cache_control = cache;
      }
      const previous = combined.at(-1);
      if (
        message.role === "user" &&
        previous?.role === "user" &&
        Array.isArray(previous.content) &&
        Array.isArray(message.content)
      )
        previous.content.push(...message.content);
      else combined.push(message);
    }
    payload.messages.splice(0, payload.messages.length, ...combined);
  }
  for (const message of payload.messages) {
    if (!Array.isArray(message.content)) continue;
    message.content = message.content.map((part: Record<string, unknown>) => {
      if (part.type === "tool_result") {
        if (part.is_error === false) delete part.is_error;
        const result = results.get(String(part.tool_use_id));
        if (result?.cacheControl) part.cache_control = result.cacheControl;
        if (
          input.toolSearchEnabled &&
          Array.isArray(result?.content) &&
          result.content.some((b) => b.type === "tool_reference")
        ) {
          part.content = result.content.flatMap((b): object[] =>
            b.type === "tool_reference"
              ? [{ type: "tool_reference", tool_name: b.toolName }]
              : b.type === "text"
                ? [{ type: "text", text: b.text }]
                : [],
          );
        }
      }
      const source = part.source;
      const mime =
        source && typeof source === "object" && "media_type" in source
          ? String(source.media_type)
          : "";
      if (part.type === "image" && mime.startsWith("video/")) return { ...part, type: "video" };
      if (part.type === "image" && mime === "application/pdf") return { ...part, type: "document" };
      if (
        part.type === "image_url" &&
        part.image_url &&
        typeof part.image_url === "object" &&
        "url" in part.image_url
      ) {
        const url = String(part.image_url.url);
        if (url.startsWith("data:video/")) return { type: "video_url", video_url: { url } };
        const audio = /^data:audio\/([^;]+);base64,(.*)$/.exec(url);
        if (audio)
          return { type: "input_audio", input_audio: { format: audio[1], data: audio[2] } };
      }
      return part;
    });
  }
}

export async function* streamPiRequest(
  plan: NativeModelRequest,
  input: PiRequest,
  binding: ResolvedPiModel,
  modelRelay?: ModelRelayPort,
): AsyncGenerator<ModelEvent> {
  const signal = input.abortSignal ?? new AbortController().signal;
  let signedReasoningReset = false;
  yield* streamAdmittedRequest(plan, signal, async function* (attempt, progress) {
    const request = await attempt.open();
    const isRelay = request.baseUrl === MODEL_RELAY_PLACEHOLDER_BASE_URL;
    const legacyApi = protocols[request.kind];
    const { runtime, selected: target } =
      request.piManaged && !isRelay
        ? await openPiModel(binding.providerId, request.modelId)
        : await openIsolatedModel({
            api: legacyApi,
            provider: isRelay ? binding.providerId : "ling-" + binding.providerId,
            id: request.modelId,
            name: request.modelId,
            baseUrl: isRelay
              ? MODEL_RELAY_PLACEHOLDER_BASE_URL
              : endpoint(legacyApi, request.baseUrl),
            reasoning: false,
            cost,
            input: ["text", "image"],
            contextWindow: binding.properties.contextWindow,
            // Pi 默认把中途系统消息并入前缀，工具批次后的增量提醒需要保留原有位置。
            compat: {
              supportsMidConvoSystemMessages: binding.properties.supportsMidConversationSystem,
            },
            maxTokens: plan.maxTokens,
          });
    const api = target.api;
    const tools = input.tools
      ?.filter((t) => !t.providerNative)
      .map((t) =>
        piTool(t, {
          providerKind: request.kind,
          modelId: target.id,
          requiresMfjsToolSchema: binding.properties.requiresMfjsToolSchema,
        }),
      );
    const messages = transcript(input.messages, target, binding.properties.inputFormat);
    if (tools?.length && messages[0]?.role === "system") messages[0].toolsAdded = tools;
    let failure: unknown;
    // 每个独立请求使用本次准入的凭据，不能借用主对话的 OAuth、信号或上下文。

    if (!isRelay && request.piManaged && runtime.isUsingOAuth(target.provider))
      await withPiAuthFetch(request.fetch, () =>
        runtime.getAuth(target, { signal: attempt.signal }),
      );
    let events: AsyncIterable<AssistantMessageEvent>;
    if (isRelay) {
      if (!modelRelay) {
        throw Object.assign(new Error("Local model relay unavailable"), {
          code: LOCAL_MODEL_RELAY_UNAVAILABLE_ERROR_CODE,
          retryable: true,
        });
      }
      const invocationSessionId = getCurrentModelInvocationContext()?.sessionId;
      events = modelRelay.stream(
        {
          ...(invocationSessionId ? { sessionId: invocationSessionId } : {}),
          providerId: binding.providerId,
          modelId: request.modelId,
          ...(request.reasoningLevel ? { reasoningLevel: request.reasoningLevel } : {}),
          maxTokens: plan.maxTokens,
          cacheRetention: "none",
          context: {
            messages,
            ...(messages[0]?.role === "system" ? {} : tools ? { tools } : {}),
          },
        },
        attempt.signal,
      ) as AsyncIterable<AssistantMessageEvent>;
    } else {
      events = runtime.streamSimple(
        target,
        normalizeContext({ messages, tools: messages[0]?.role === "system" ? undefined : tools }),
        {
          apiKey: request.piManaged ? undefined : request.apiKey,
          reasoning: piReasoning(target, request.reasoningLevel),
          headers: toolSearchHeaders(
            request.headers,
            request.kind === "anthropic" && input.toolSearchEnabled,
          ),
          cacheRetention: "none",
          maxRetries: plan.providerRetries,
          maxRetryDelayMs: plan.maxRetryDelayMs,
          maxTokens: plan.maxTokens,
          signal: attempt.signal,
          onPayload(payload) {
            adaptPayload(payload, request, input, binding);
          },
          async fetch(url, init) {
            try {
              const response = await request.fetch(url, init);
              failure = undefined;
              if (!response.ok)
                failure = Object.assign(new Error("Model HTTP " + response.status), {
                  responseStatus: response.status,
                  statusCode: response.status,
                  responseHeaders: Object.fromEntries(response.headers),
                });
              return response;
            } catch (error) {
              failure = error;
              throw error;
            }
          },
        },
      );
    }
    const iterator = events[Symbol.asyncIterator]();
    while (true) {
      const next = await attempt.next(iterator);
      if (next.done) throw new Error("Pi model stream ended before completion");
      const event = next.value;
      if (event.type === "error") {
        if (
          !failure &&
          api === "openai-completions" &&
          event.error.errorMessage === "Provider finish_reason: max_tokens"
        ) {
          const finish = piFinish({ type: "done", reason: "length", message: event.error });
          await attempt.complete(finish);
          yield finish;
          return;
        }
        attempt.signal.throwIfAborted();
        // Pi 的错误事件保留拒绝原因，传输层保留状态码。仅针对明确的签名拒绝修复本次请求副本。
        if (!progress.committed && !signedReasoningReset && failure instanceof Error) {
          const detail = Object.assign(
            new Error(event.error.errorMessage || failure.message),
            failure,
          );
          const repaired = repairReasoningHistoryAfterRejection(
            input.messages,
            detail,
            request.kind,
          );
          if (repaired) {
            input = { ...input, messages: repaired };
            signedReasoningReset = true;
            throw new ReasoningRepairRequest();
          }
        }
        throw failure ?? new Error(event.error.errorMessage || "Pi model request failed");
      }
      if (event.type === "done") {
        // Pi 可以在没有任何输出时正常 stop。此时由同一个准入和重试预算处理，避免把空答复写成成功。
        if (
          !progress.committed &&
          event.reason === "stop" &&
          !event.message.content.length &&
          !event.message.usage.totalTokens
        )
          throw new EmptyCompletionError();
        const finish = piFinish(event);
        if (signedReasoningReset) finish.signedReasoningReset = true;
        await attempt.complete(finish);
        yield finish;
        return;
      }
      if (event.type !== "start") progress.committed = true;
      if (event.type === "toolcall_start" || event.type === "toolcall_delta") {
        const block = event.partial.content[event.contentIndex];
        if (block?.type === "toolCall") {
          if (event.type === "toolcall_start")
            yield { type: "tool_input_start", id: block.id, toolName: block.name };
          else yield { type: "tool_input_delta", id: block.id, delta: event.delta };
        }
      }
      if (event.type === "toolcall_end") yield { type: "tool_input_end", id: event.toolCall.id };
      const mapped = desktopModelEvent(api, event);
      if (mapped) yield mapped;
    }
  });
}

export async function collectPiResult(events: AsyncIterable<ModelEvent>): Promise<ModelTextResult> {
  const toolCalls: NonNullable<ModelTextResult["toolCalls"]> = [];
  const reasoning: NonNullable<ModelTextResult["reasoning"]> = [];
  const textBlocks: NonNullable<ModelTextResult["textBlocks"]> = [];
  for await (const event of events) {
    switch (event.type) {
      case "text_start":
        textBlocks.push({ type: "text", text: "", blockIndex: Number(event.id) });
        break;
      case "text_delta":
        textBlocks[textBlocks.length - 1]!.text += event.text;
        break;
      case "reasoning_start":
        reasoning.push({ type: "reasoning", text: "", blockIndex: Number(event.id) });
        break;
      case "reasoning_delta":
        reasoning[reasoning.length - 1]!.text += event.text;
        break;
      case "reasoning_end":
        reasoning[reasoning.length - 1]!.providerOptions = event.providerMetadata;
        break;
      case "tool_call":
        toolCalls.push(event.toolCall);
        break;
      case "error":
        throw event.error;
      case "finish":
        return {
          text: textBlocks.map((t) => t.text).join(""),
          textBlocks,
          reasoning,
          toolCalls,
          usage: event.usage,
          finishReason: event.finishReason,
          ...(event.signedReasoningReset ? { signedReasoningReset: true } : {}),
        };
    }
  }
  throw new Error("Pi model stream ended before completion");
}
