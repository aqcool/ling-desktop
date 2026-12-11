import { piReply } from "./pi-wire.js";
import { wireResult } from "./pi-capture.js";
import http, { type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { describe, expect, it } from "vitest";
import {
  TestPiModelAdapter as PiModelAdapter,
  TestProviderConfigFixture,
} from "./test-provider-config.js";
import { executeAdapterGenerateText } from "./test-adapter-model.js";

describe("Pi Responses and Chat Completions", () => {
  it("collects compact summaries from the Pi Responses stream", async () => {
    const requests: Array<{ method?: string; url?: string }> = [];
    const server = http.createServer((request, response) => {
      requests.push({ method: request.method, url: request.url });
      request.resume();
      response.writeHead(200, { "content-type": "text/event-stream" });
      void piReply("openai-responses", "gpt-5.5-e2e", "RESPONSES_COMPACT_SUMMARY_MARKER")
        .text()
        .then((body) => response.end(body));
    });

    try {
      const baseURL = await listenServer(server);
      const adapter = new PiModelAdapter({
        registry: new TestProviderConfigFixture({
          env: {},
          providers: {
            responses: {
              apiKey: "sk-e2e-fake",
              baseURL,
              kind: "openai",
            },
          },
        }),
        retry: { maxAttempts: 1 },
      });

      const result = await executeAdapterGenerateText(adapter, {
        messages: [{ role: "user", content: "compact" }],
        providerId: "responses" as never,
        modelId: "gpt-5.5-e2e" as never,
      });

      expect(result.text).toBe("RESPONSES_COMPACT_SUMMARY_MARKER");
      expect(requests).toEqual([{ method: "POST", url: "/responses" }]);
    } finally {
      await closeServer(server);
    }
  });

  it("keeps OpenAI-compatible models on Chat Completions", async () => {
    const requests: Array<{ method?: string; url?: string }> = [];
    const server = http.createServer((request, response) => {
      requests.push({ method: request.method, url: request.url });
      request.resume();
      response.writeHead(200, { "content-type": "text/event-stream" });
      void piReply("openai-chat-completions", "compat-e2e", "CHAT_COMPLETIONS_MARKER")
        .text()
        .then((body) => response.end(body));
    });

    try {
      const baseURL = await listenServer(server);
      const registry = new TestProviderConfigFixture({
        env: {},
        providers: {
          compatible: {
            apiKey: "sk-e2e-fake",
            baseURL,
            kind: "openai-compatible",
          },
        },
      });

      const result = await wireResult({
        model: registry.resolve("compatible/compat-e2e"),
        prompt: "chat",
      });

      expect(result.text).toBe("CHAT_COMPLETIONS_MARKER");
      expect(result.finishReason).toBe("stop");
      expect(requests).toEqual([{ method: "POST", url: "/chat/completions" }]);
    } finally {
      await closeServer(server);
    }
  });
});

async function listenServer(server: Server): Promise<string> {
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });
  const address = server.address() as AddressInfo;
  return `http://127.0.0.1:${address.port}`;
}

async function closeServer(server: Server): Promise<void> {
  if (!server.listening) return;
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}
