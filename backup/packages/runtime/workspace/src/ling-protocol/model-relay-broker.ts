import { randomUUID } from "node:crypto";
import type { ModelRelayPort } from "@ling/contracts";
import {
  LOCAL_MODEL_RELAY_UNAVAILABLE_ERROR_CODE,
  lingProtocolMethods,
  lingProtocolNotifications,
  modelRelayStreamStartResultSchema,
  type ModelRelayNormalizedError,
  type ModelRelayStreamEvent,
  type ModelRelayStreamRequest,
} from "@ling/shared";
import type { LingProtocolAgentServerContext } from "./server-types.js";

interface ActiveRelayStream {
  readonly queue: Array<unknown>;
  done: boolean;
  error?: Error;
  waiter?: { resolve: () => void };
}

function toRelayError(normalized: ModelRelayNormalizedError): Error {
  return Object.assign(new Error(normalized.message), {
    ...(normalized.code ? { code: normalized.code } : {}),
    ...(normalized.statusCode !== undefined
      ? { statusCode: normalized.statusCode, responseStatus: normalized.statusCode }
      : {}),
    ...(normalized.retryAfterMs !== undefined ? { retryAfterMs: normalized.retryAfterMs } : {}),
    ...(normalized.retryable !== undefined ? { retryable: normalized.retryable } : {}),
  });
}

function unavailableError(message = "Local model relay unavailable"): Error {
  return Object.assign(new Error(message), {
    code: LOCAL_MODEL_RELAY_UNAVAILABLE_ERROR_CODE,
    retryable: true,
  });
}

export interface ProtocolModelRelayBroker extends ModelRelayPort {
  handleStreamEvent(event: ModelRelayStreamEvent): void;
  disconnectAll(error: Error): void;
}

/**
 * Agent 侧模型中继 Broker：
 * 将远端 Pi 的模型流请求经 Ling Protocol 反向交给已连接客户端执行，并按序号还原为 AsyncIterable。
 */
export function createProtocolModelRelayBroker(
  context: LingProtocolAgentServerContext,
): ProtocolModelRelayBroker {
  const streams = new Map<string, ActiveRelayStream>();

  function wake(stream: ActiveRelayStream): void {
    const waiter = stream.waiter;
    stream.waiter = undefined;
    waiter?.resolve();
  }

  function handleStreamEvent(event: ModelRelayStreamEvent): void {
    const stream = streams.get(event.requestId);
    if (!stream || stream.done) return;
    if (event.kind === "event") {
      stream.queue.push(event.event);
      wake(stream);
      return;
    }
    if (event.kind === "end") {
      stream.done = true;
      wake(stream);
      return;
    }
    stream.error = toRelayError(event.error);
    stream.done = true;
    wake(stream);
  }

  function disconnectAll(error: Error): void {
    const relayError = unavailableError(error.message || "Local model relay disconnected");
    for (const stream of streams.values()) {
      if (stream.done) continue;
      stream.error = relayError;
      stream.done = true;
      wake(stream);
    }
    streams.clear();
  }

  function sendAbort(requestId: string): void {
    try {
      context.notify({
        method: lingProtocolNotifications.modelStreamAbort,
        params: { requestId },
      });
    } catch {
      // 传输已关闭时忽略取消通知发送失败。
    }
  }

  async function* stream(
    request: Omit<ModelRelayStreamRequest, "requestId">,
    signal?: AbortSignal,
  ): AsyncIterable<unknown> {
    signal?.throwIfAborted();
    const requestId = randomUUID();
    const state: ActiveRelayStream = { queue: [], done: false };
    streams.set(requestId, state);

    const onAbort = () => {
      if (!state.done) {
        state.error = signal?.reason instanceof Error ? signal.reason : new Error("Aborted");
        state.done = true;
        wake(state);
      }
      sendAbort(requestId);
    };
    signal?.addEventListener("abort", onAbort, { once: true });

    try {
      await context.requestClient(
        lingProtocolMethods.interactionModelStreamStart,
        { ...request, requestId },
        modelRelayStreamStartResultSchema,
        { signal },
      );

      while (true) {
        while (state.queue.length > 0) {
          yield state.queue.shift()!;
        }
        if (state.error) throw state.error;
        if (state.done) return;
        await new Promise<void>((resolve) => {
          state.waiter = { resolve };
        });
      }
    } finally {
      signal?.removeEventListener("abort", onAbort);
      if (!state.done) {
        state.done = true;
        sendAbort(requestId);
      }
      streams.delete(requestId);
    }
  }

  return {
    stream,
    handleStreamEvent,
    disconnectAll,
  };
}
