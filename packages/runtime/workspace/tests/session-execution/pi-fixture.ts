import { expect } from "vitest";
import { PiModelAdapter } from "@zcode/adapters/model";
import type { ModelRequest, TurnInputIntentMetadata } from "@zcode/contracts";
import { firstFrame, visibleFrame, SSE_HEADERS } from "../helpers/fake-provider-wire.js";
export function intent(id: string): TurnInputIntentMetadata {
  return {
    inputOrigin: "desktop",
    kind: "sendText",
    clientId: "desktop",
    sourceCommandId: id,
    queueItemId: id,
    admissionSeq: 1,
    admittedAt: Date.now(),
    requestedDelivery: "startNow",
    admittedDelivery: "startNow",
  };
}

export const route = "anthropic-messages";
export function textStream(text: string) {
  return (
    firstFrame(route, 1) +
    visibleFrame(route, 1, text) +
    'event: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":2}}\n\nevent: message_stop\ndata: {"type":"message_stop"}\n\n'
  );
}

export function wireFixture(
  requests: ModelRequest[],
  respond: (index: number, request: Request) => string | Response | Promise<string>,
  maxAttempts = 1,
) {
  const adapter = new PiModelAdapter({
    retry: { maxAttempts, baseDelayMs: 1 },
    transport: async (url, init) => {
      const request = new Request(url, init);
      const body = await request.json();
      requests.push({ ...body, abortSignal: request.signal });
      expect(new URL(request.url).pathname).toBe("/v1/messages");
      expect(request.headers.get("x-api-key")).toBe("registry-test-key");
      expect(body.model).toBe("glm-4.6");
      expect(body.stream).toBe(true);
      expect(body.output_config.effort).toBeDefined();
      const response = await respond(requests.length, request);
      return response instanceof Response
        ? response
        : new Response(response, { headers: SSE_HEADERS });
    },
  });
  return adapter;
}

export function fixture(...args: Parameters<typeof wireFixture>) {
  const adapter = wireFixture(...args);
  const create = adapter.createModel.bind(adapter);
  adapter.createModel = (options) => {
    const model = create(options);
    const forbidden = () => {
      throw new Error("Pi called the legacy model executor");
    };
    model.streamText = forbidden;
    model.generateText = forbidden;
    return model;
  };
  return adapter;
}

export function forkInput({ info }: import("@zcode/contracts").MessageWithParts) {
  const anchor = info.anchor!;
  return {
    sourceCommandId: "fork-" + info.id,
    goalBoundary: { kind: "none" as const },
    target: {
      productTurnId: anchor.productTurnId ?? "turn",
      transcriptTurnId: anchor.turnId!,
      orderedMessageIds: anchor.orderedMessageIds!,
      boundaryMessageId: info.id,
    },
  };
}
