import type { AssistantMessageEvent } from "@earendil-works/pi-ai";
import type { ModelRelayPort } from "@ling/contracts";
import { LOCAL_MODEL_RELAY_UNAVAILABLE_ERROR_CODE } from "@ling/shared";

export function startSessionRelayStream(options: {
  modelRelay?: ModelRelayPort;
  sessionId: string;
  providerId: string;
  modelId: string;
  reasoningLevel?: string;
  maxTokens?: number;
  messages: unknown[];
  tools?: unknown[];
  signal: AbortSignal;
}): AsyncIterable<AssistantMessageEvent> {
  if (!options.modelRelay) {
    throw Object.assign(new Error("Local model relay unavailable"), {
      code: LOCAL_MODEL_RELAY_UNAVAILABLE_ERROR_CODE,
      retryable: true,
    });
  }
  return options.modelRelay.stream(
    {
      sessionId: options.sessionId,
      providerId: options.providerId,
      modelId: options.modelId,
      ...(options.reasoningLevel ? { reasoningLevel: options.reasoningLevel } : {}),
      ...(options.maxTokens !== undefined ? { maxTokens: options.maxTokens } : {}),
      context: {
        messages: options.messages,
        ...(options.tools ? { tools: options.tools } : {}),
      },
    },
    options.signal,
  ) as AsyncIterable<AssistantMessageEvent>;
}
