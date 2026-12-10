import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { recordStreamTextDebug } from "../src/model/runner-debug.js";
import type { PiModelTextRequest, ResolvedPiModel } from "../src/model/runner-runtime.js";

describe("recordStreamTextDebug failed-stream aggregate settling", () => {
  let debugDir: string;

  beforeEach(async () => {
    debugDir = await mkdtemp(join(tmpdir(), "zcode-model-io-debug-"));
  });

  afterEach(async () => {
    await rm(debugDir, { recursive: true, force: true });
  });

  const resolved = {
    modelId: "test-model",
    providerId: "test-provider",
    headers: {},
    providerKind: "anthropic",
  } as unknown as ResolvedPiModel;

  const request = {
    messages: [],
    metadata: { sessionId: "sess-runner-debug-abort" },
  } as unknown as PiModelTextRequest;

  it("records cancellation without waiting for a response", async () => {
    const startedAt = Date.now();
    await recordStreamTextDebug({
      attempt: 1,
      debugDir,
      error: new Error("v4 session stopped"),
      isDev: true,
      request,
      requestId: "req-abort-1",
      resolved,
      startedAt,
    });
    const elapsedMs = Date.now() - startedAt;

    expect(elapsedMs).toBeLessThan(5_000);

    const files = await readdir(debugDir);
    expect(files.length).toBe(1);
    const content = await readFile(join(debugDir, files[0]!), "utf8");
    const record = JSON.parse(content.trim()) as {
      error?: { message?: string };
      type?: string;
    };
    expect(record.type).toBe("model_io");
    expect(record.error?.message).toBe("v4 session stopped");
  }, 10_000);

  it("still records settled aggregates on the failed path", async () => {
    await recordStreamTextDebug({
      attempt: 1,
      debugDir,
      error: new Error("provider 500"),
      isDev: true,
      request,
      requestId: "req-failed-1",
      response: { responseId: "resp-1" },
      resolved,
      startedAt: Date.now(),
    });

    const files = await readdir(debugDir);
    expect(files.length).toBe(1);
    const content = await readFile(join(debugDir, files[0]!), "utf8");
    const record = JSON.parse(content.trim()) as {
      response?: { responseId?: string };
    };
    expect(record.response?.responseId).toBe("resp-1");
  });
});
