import { runDesktopSession } from "@ling/pi-runtime";
import {
  forkInput,
  intent,
  fixture,
  wireFixture,
  route,
  textStream,
} from "./session-execution/pi-fixture.js";
import { DatabaseSync } from "node:sqlite";
import { SessionManager } from "@earendil-works/pi-coding-agent";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { beforeAll, expect, it, vi } from "vitest";
import { PiModelAdapter } from "@zcode/adapters/model";
import { successStream, SSE_HEADERS } from "./helpers/fake-provider-wire.js";
import { createSqliteSessionStore } from "@zcode/adapters/storage";
import { commandEnvelopeSchema, queueItemSchema } from "@zcode/shared/zcode-protocol-v4";
import {
  inputIntentMetadata,
  inputIntentMetadataFromQueueItem,
} from "../src/zcode-protocol-v4/commands/input-intent.js";
import { ProductProjection } from "../src/zcode-protocol-v4/index.js";
import { synthesizeEventsFromMessages } from "../src/zcode-protocol-v4/transcript-hydration.js";
import {
  SessionEventType,
  createSessionId,
  type ModelRequest,
  type TurnInputIntentMetadata,
} from "@zcode/contracts";
import { createAccountProviderConfig } from "./provider-config-fixtures.js";
import {
  createRegistryBackedTestApp,
  createTestProviderRegistry,
} from "./helpers/registry-backed-test-app.js";

beforeAll(async () => {
  const dir = await mkdtemp(join(tmpdir(), "isolated-pi-agent-"));
  vi.stubEnv("PI_CODING_AGENT_DIR", dir);
  return async () => {
    vi.unstubAllEnvs();
    await rm(dir, { recursive: true, force: true });
  };
});

function historyOptions(
  cwd: string,
  sessionStore: Awaited<ReturnType<typeof createSqliteSessionStore>>,
) {
  return {
    desktopPi: runDesktopSession,
    sessionStore,
    env: { ZCODE_STORAGE_DIR: cwd },
    skipUserConfig: true,
    runtimeConfig: { workingDirectory: cwd },
    configuredDefaultModelSelection: { providerId: "zai", modelId: "glm-4.6" },
  };
}

it("projects Pi bash output and nonzero exit into distinct terminal rows", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "pi-bash-"));
  const store = await createSqliteSessionStore({ dbPath: join(cwd, "history.sqlite") });
  const app = await createRegistryBackedTestApp({
    ...historyOptions(cwd, store),
    modelAdapter: fixture([], (index) =>
      index > 2
        ? textStream("finished")
        : successStream(route, index, {
            toolName: "bash",
            toolCallId: "bash-" + index,
            toolInput: { command: index === 1 ? "echo 11111" : "echo failed >&2; exit 7" },
          }),
    ),
  });
  try {
    const turn = await app.submitPrompt("bash", { intent: intent("bash") });
    const messages = await store.messages({ sessionID: app.sessionId });
    const cold = synthesizeEventsFromMessages(messages, { sessionId: app.sessionId });
    for (const events of [turn.events, cold]) {
      const projection = new ProductProjection(app.sessionId, "live");
      for (const event of events) projection.applyEvent(event);
      const rows = projection.getSnapshot().rows.window.filter((row) => row.kind === "toolCall");
      expect(rows.map((row) => [row.toolCallId, row.status])).toEqual([
        ["bash-1", "success"],
        ["bash-2", "error"],
      ]);
      expect(rows[0].output?.text.trim()).toBe("11111");
      expect(rows[1].error?.message).toContain("failed");
    }
    expect(
      turn.events.filter(
        (event) =>
          event.type === SessionEventType.ToolCallResult ||
          event.type === SessionEventType.ToolCallError,
      ),
    ).toHaveLength(2);
  } finally {
    await app.close();
    store.close();
    await rm(cwd, { recursive: true, force: true });
  }
}, 30000);

it("runs native Pi tools without default prompts or per-input engine flags", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "desktop-pi-"));
  const requests: ModelRequest[] = [];
  const approvals: string[] = [];
  const store = await createSqliteSessionStore({ dbPath: join(cwd, "history.sqlite") });
  const app = await createRegistryBackedTestApp({
    desktopPi: runDesktopSession,
    sessionStore: store,
    env: { PI_CODING_AGENT_DIR: join(cwd, "agent") },
    skipUserConfig: true,
    runtimeConfig: { workingDirectory: cwd, modelStreaming: "on" },
    configuredDefaultModelSelection: { providerId: "zai", modelId: "glm-4.6" },
    permissionBroker: {
      async requestPermission(request) {
        approvals.push(request.toolCallId);
        return { decision: "deny" };
      },
    },
    modelAdapter: wireFixture(requests, (index) => {
      if (index > 2) return textStream("Pi finished");
      const id = index === 1 ? "first-write" : "allowed";
      return successStream(route, index, {
        toolName: "write",
        toolCallId: id,
        toolInput: { path: id, content: "done" },
      });
    }),
  });
  try {
    const send = async (text: string, metadata: TurnInputIntentMetadata) => {
      const receipt = await app.sendInput(text, {
        intent: metadata,
        delivery: "start_turn",
        inputId: text,
      });
      if (receipt.kind !== "started_turn") throw new Error(receipt.kind);
      return receipt.completion;
    };
    await send("first", intent("first"));
    expect(requests[0].tools?.map((t) => t.name)).toContain("write");
    expect(approvals).toEqual([]);
    expect(await readFile(join(cwd, "first-write"), "utf8")).toBe("done");
    expect(await readFile(join(cwd, "allowed"), "utf8")).toBe("done");
    expect(JSON.stringify(requests[2].messages)).toContain('"tool_use_id":"allowed"');
    const pi = SessionManager.open(
      join(cwd, "history.sqlite.pi-sessions", app.sessionId + ".jsonl"),
    );
    expect(
      pi
        .getBranch()
        .flatMap((entry) =>
          entry.type === "message" && entry.message.role === "toolResult"
            ? [entry.message.toolCallId]
            : [],
        ),
    ).toEqual(["first-write", "allowed"]);
    await send("second", intent("second"));
    expect(JSON.stringify(requests[3].messages)).toContain("Pi finished");
    await app.submitPrompt("plugin follow-up");
    expect(requests).toHaveLength(5);
    expect(requests[4].tools?.map((tool) => tool.name)).toContain("write");
  } finally {
    await app.close();
    store.close();
    await rm(cwd, { recursive: true, force: true });
  }
}, 30000);

it("restores the active Pi branch without the SQLite message projection after restart and cancels an in-flight Pi request", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "pi-resume-"));
  const dbPath = join(cwd, "history.sqlite");
  const sessionId = createSessionId("pi-resume");
  const requests: ModelRequest[] = [];
  const active = Promise.withResolvers<void>();
  const controller = new AbortController();
  try {
    for (const resume of [false, true]) {
      if (resume) {
        const file = join(dbPath + ".pi-sessions", sessionId + ".jsonl");
        const manager = SessionManager.open(file);
        expect(manager.getSessionId()).toBe(sessionId);
        expect(
          manager
            .getBranch()
            .filter((e) => e.type === "message")
            .map((e) => e.message.role),
        ).toEqual(["user", "assistant"]);
        const db = new DatabaseSync(dbPath);
        db.prepare("delete from part where session_id=?").run(sessionId);
        db.prepare("delete from message where session_id=?").run(sessionId);
        db.close();
      }
      const store = await createSqliteSessionStore({ dbPath });
      const app = await createRegistryBackedTestApp({
        sessionId,
        ...historyOptions(cwd, store),
        resume,
        modelAdapter: fixture(requests, async (index, request) => {
          if (index === 2) {
            active.resolve();
            await new Promise((_, reject) =>
              request.signal.addEventListener("abort", () => reject(request.signal.reason), {
                once: true,
              }),
            );
          }
          return textStream("stored reply");
        }),
      });
      try {
        if (!resume) {
          await app.submitPrompt("initial", { intent: intent("initial") });
          continue;
        }
        expect(JSON.stringify(await app.loadSessionTranscript())).toContain("stored reply");
        const pending = app.submitPrompt("cancel", {
          intent: intent("cancel"),
          abortSignal: controller.signal,
        });
        await active.promise;
        controller.abort();
        await expect(pending).rejects.toBeDefined();
        expect(requests[1].abortSignal?.aborted).toBe(true);
        expect(JSON.stringify(requests[1].messages)).toContain("stored reply");
        expect(requests[1].tools?.map((t) => t.name)).toContain("read");
        expect((await app.submitPrompt("continue", { intent: intent("continue") })).response).toBe(
          "stored reply",
        );
        expect(requests).toHaveLength(3);
      } finally {
        await app.close();
        store.close();
      }
    }
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}, 30000);

it("keeps queue promotion independent from the retired per-input engine flag", () => {
  const command = commandEnvelopeSchema.parse({
    commandId: "one",
    sessionId: "session",
    clientId: "desktop",
    type: "sendText",
    payload: { text: "hello" },
    inputOrigin: "desktop",
    issuedAt: Date.now(),
    workspace: { workspacePath: "/workspace", workspaceKey: "/workspace" },
  });
  const { admissionSeq, requestedDelivery, admittedDelivery, ...admitted } = inputIntentMetadata(
    command,
    { text: "hello", requestedDelivery: "queue" },
  );
  const queued = queueItemSchema.parse({
    ...admitted,
    desktopPi: runDesktopSession,
    delivery: { requested: requestedDelivery, admitted: admittedDelivery },
    order: { admissionSeq },
    steer: { state: "notRequested" },
    dispatch: { state: "queued" },
  });
  expect(inputIntentMetadataFromQueueItem(queued, "hello")).not.toHaveProperty("desktopPi");
});

it("refreshes desktop account credentials before every Pi tool round", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "pi-auth-"));
  const registry = createTestProviderRegistry();
  const provider = registry.getProvider("zai")!;
  registry.replace(
    [
      {
        ...provider,
        config: createAccountProviderConfig({
          apiFormat: "anthropic-messages",
          baseURL: "https://account.test/v1",
          models: ["glm-4.6"],
        }),
      },
    ],
    "account fixture",
  );
  let refreshes = 0;
  const keys: string[] = [];
  const store = await createSqliteSessionStore({ dbPath: join(cwd, "history.sqlite") });
  const app = await createRegistryBackedTestApp({
    desktopPi: runDesktopSession,
    sessionStore: store,
    env: {},
    skipUserConfig: true,
    providerRegistry: registry,
    runtimeConfig: { workingDirectory: cwd },
    configuredDefaultModelSelection: { providerId: "zai", modelId: "glm-4.6" },
    permissionBroker: {
      async requestPermission() {
        return { decision: "deny" };
      },
    },
    providerRuntimeHeadersPort: {
      shouldRefreshBeforeModelRequest: () => true,
      async refreshBeforeModelRequest() {
        return {
          headersApplied: true,
          requestAuth: {
            apiKey: "key-" + ++refreshes,
            headers: { "x-test-round": String(refreshes) },
          },
        };
      },
    },
    modelAdapter: new PiModelAdapter({
      retry: { maxAttempts: 1 },
      transport: async (url, init) => {
        const req = new Request(url, init);
        expect(new URL(req.url).pathname).toEqual("/v1/messages");
        keys.push(req.headers.get("x-api-key") + "-" + req.headers.get("x-test-round"));
        return new Response(
          keys.length === 1
            ? successStream(route, 1, {
                toolName: "read",
                toolCallId: "read-one",
                toolInput: { path: "test" },
              })
            : textStream("ok"),
          { headers: SSE_HEADERS },
        );
      },
    }),
  });
  try {
    expect((await app.submitPrompt("test", { intent: intent("test") })).response).toBe("ok");
    expect(keys).toEqual(["key-1-1", "key-2-2"]);
  } finally {
    await app.close();
    store.close();
    await rm(cwd, { recursive: true, force: true });
  }
}, 30000);

it("migrates an encrypted subscription view and serializes Pi refresh across two runtimes", async () => {
  const { createPiSubscription } = await import("@zcode/provider-node/pi-auth");
  const lockDirectory = await mkdtemp(join(tmpdir(), "pi-credential-lock-"));
  const key = "subscription-oauth:fixture";
  let raw: string | null = JSON.stringify({
    accessToken: "expired",
    refreshToken: "old",
    expiresAt: Date.now() - 1000,
    accountId: "account",
  });
  let exchanges = 0;
  const create = () =>
    createPiSubscription({
      providerId: "fixture",
      vendor: "openai-chatgpt",
      lockDirectory,
      storage: {
        async load(id) {
          expect(id).toBe(key);
          return raw;
        },
        async updateMany(changes, options) {
          if (options.expected[key] !== raw) return false;
          raw = changes[key];
          return true;
        },
      },
      fetch: async (url, init) => {
        expect(new URL(String(url)).hostname).toBe("auth.openai.com");
        expect(String(init?.body)).toContain("refresh_token=old");
        exchanges++;
        return Response.json({ access_token: "new", refresh_token: "rotated", expires_in: 3600 });
      },
    });
  try {
    const a = create(),
      b = create();
    const results = await Promise.all([a.models.getAuth(a.id), b.models.getAuth(b.id)]);
    expect(exchanges).toBe(1);
    expect(results.map((r) => r?.auth.apiKey)).toEqual(["new", "new"]);
    expect(results[0]?.auth.headers?.["ChatGPT-Account-ID"]).toBe("account");
    expect(JSON.parse(raw!)).toMatchObject({ accessToken: "new", refreshToken: "rotated" });
    expect(await a.credentials.read("other")).toBeUndefined();
    await a.models.logout(a.id);
    expect(await b.models.getAuth(b.id)).toBeUndefined();
    expect(raw).toBeNull();
  } finally {
    await rm(lockDirectory, { recursive: true, force: true });
  }
});

it("reads desktop subscription auth in Pi without requesting a Host token", async () => {
  const { ProviderApiConfig, ProviderConfig, SubscriptionOAuthAccessConfig } =
    await import("@zcode/provider");
  const cwd = await mkdtemp(join(tmpdir(), "pi-subscription-"));
  const registry = createTestProviderRegistry();
  const provider = registry.getProvider("zai")!;
  registry.replace(
    [
      {
        ...provider,
        config: new ProviderConfig({
          access: new SubscriptionOAuthAccessConfig({ vendor: "anthropic" }),
          api: new ProviderApiConfig({
            type: "anthropic-messages",
            baseUrl: "https://api.anthropic.com/v1",
          }),
          builtinModelIds: ["glm-4.6"],
          personalModelIds: [],
          enabled: true,
          visibility: "visible",
        }),
      },
    ],
    "subscription fixture",
  );
  let hostCalls = 0;
  const store = await createSqliteSessionStore({ dbPath: join(cwd, "history.sqlite") });
  const app = await createRegistryBackedTestApp({
    desktopPi: runDesktopSession,
    sessionStore: store,
    env: { ZCODE_CREDENTIALS_FILE: join(cwd, "credentials.json") },
    skipUserConfig: true,
    providerRegistry: registry,
    runtimeConfig: { workingDirectory: cwd },
    configuredDefaultModelSelection: { providerId: "zai", modelId: "glm-4.6" },
    piCredentialStore: {
      async load(key) {
        expect(key).toBe("subscription-oauth:zai");
        return JSON.stringify({
          accessToken: "fixture-token",
          refreshToken: "fixture-refresh",
          expiresAt: Date.now() + 3600000,
        });
      },
      async updateMany() {
        throw new Error("unexpected credential mutation");
      },
    },
    providerRuntimeHeadersPort: {
      shouldRefreshBeforeModelRequest: () => true,
      async refreshBeforeModelRequest() {
        hostCalls++;
        throw new Error("unexpected Host refresh");
      },
    },
    modelAdapter: new PiModelAdapter({
      retry: { maxAttempts: 1 },
      transport: async (url, init) => {
        const request = new Request(url, init);
        expect(request.headers.get("x-api-key")).toBe("fixture-token");
        expect(request.headers.has("authorization")).toBe(false);
        return new Response(textStream("ok"), { headers: SSE_HEADERS });
      },
    }),
  });
  try {
    expect((await app.submitPrompt("test", { intent: intent("test") })).response).toBe("ok");
    expect(hostCalls).toBe(0);
  } finally {
    await app.close();
    store.close();
    await rm(cwd, { recursive: true, force: true });
  }
}, 30000);

it("commits one Pi browser login and drops a cancelled device login", async () => {
  const { createPiSubscription } = await import("@zcode/provider-node/pi-auth");
  const lockDirectory = await mkdtemp(join(tmpdir(), "pi-login-"));
  const records: Record<string, string | null> = {};
  let exchanges = 0;
  const storage = {
    async load(key: string) {
      return records[key] ?? null;
    },
    async updateMany(
      changes: Record<string, string | null>,
      { expected }: { expected: Record<string, string | null> },
    ) {
      if (Object.entries(expected).some(([key, value]) => (records[key] ?? null) !== value))
        return false;
      Object.assign(records, changes);
      return true;
    },
  };
  const pi = createPiSubscription({
    providerId: "fixture",
    vendor: "anthropic",
    lockDirectory,
    storage,
    fetch: async (_url, init) => {
      const body = JSON.parse(String(init?.body));
      expect(body.code).toBe("fixture");
      expect(body.code_verifier).not.toBe(body.state);
      exchanges++;
      return Response.json({ access_token: "access", refresh_token: "refresh", expires_in: 3600 });
    },
  });
  try {
    let state = "";
    await pi.models.login(pi.id, "oauth", {
      notify(event) {
        if (event.type === "auth_url") state = new URL(event.url).searchParams.get("state")!;
      },
      prompt: async () => "fixture#" + state,
    });
    expect(state).toBeTruthy();
    expect(exchanges).toBe(1);
    expect((await pi.authorize())?.auth).toEqual({ headers: { "x-api-key": "access" } });
    expect(() => pi.assertEndpoint("https://api.anthropic.com.invalid/v1")).toThrow();
    const other = createPiSubscription({
      providerId: "fixture",
      vendor: "anthropic",
      lockDirectory,
      storage,
      fetch: async () => {
        throw new Error("unexpected request");
      },
    });
    await expect(
      pi.models.login(pi.id, "oauth", {
        notify() {},
        async prompt() {
          await other.models.logout(other.id);
          return "fixture";
        },
      }),
    ).rejects.toThrow();
    expect(await other.authorize()).toBeUndefined();
    const abort = new AbortController();
    const device = createPiSubscription({
      providerId: "fixture",
      vendor: "xai",
      lockDirectory,
      storage,
      fetch: async () =>
        Response.json({
          device_code: "fixture",
          user_code: "user",
          verification_uri: "https://example.test/device",
        }),
    });
    await expect(
      device.models.login(device.id, "oauth", {
        signal: abort.signal,
        notify(event) {
          if (event.type === "device_code") abort.abort();
        },
        prompt: async () => "",
      }),
    ).rejects.toThrow();
    expect(Object.values(records).every((value) => value === null)).toBe(true);
  } finally {
    await rm(lockDirectory, { recursive: true, force: true });
  }
});

it("forks a native Pi prefix once, keeps both histories independent and refuses corrupt files", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "pi-branch-"));
  const dbPath = join(cwd, "history.sqlite");
  const sessionId = createSessionId("parent");
  const path = (id: string) => join(dbPath + ".pi-sessions", id + ".jsonl");
  const store = await createSqliteSessionStore({ dbPath });
  const requests: ModelRequest[] = [];
  const open = (id: typeof sessionId, resume = false) =>
    createRegistryBackedTestApp({
      sessionId: id,
      ...historyOptions(cwd, store),
      resume,
      modelAdapter: fixture(requests, (i) => textStream("native-answer-" + i)),
    });
  const parent = await open(sessionId);
  try {
    await parent.submitPrompt("first-input", { intent: intent("one") });
    const messages = await store.messages({ sessionID: sessionId });
    const boundary = messages.findLast((m) => m.info.role === "assistant")!;
    const fork = () => parent.runtime.forkStableConversationAtMessage(forkInput(boundary));
    await parent.submitPrompt("parent-only", { intent: intent("two") });
    const original = await readFile(path(sessionId), "utf8");
    const { forkedSessionId } = await fork();
    expect((await fork()).forkedSessionId).toBe(forkedSessionId);
    const childFile = path(forkedSessionId);
    const native = SessionManager.open(childFile);
    expect(native.getHeader()?.parentSession).toBe(path(sessionId));
    expect(native.getSessionId()).toBe(forkedSessionId);
    expect(JSON.stringify(native.getBranch())).toContain("native-answer-1");
    expect(JSON.stringify(native.getBranch())).not.toContain("parent-only");
    const child = await open(forkedSessionId, true);
    try {
      await child.submitPrompt("child-only", { intent: intent("child") });
    } finally {
      await child.close();
    }
    expect(JSON.stringify(requests.at(-1)?.messages)).toContain("native-answer-1");
    expect(JSON.stringify(requests.at(-1)?.messages)).not.toContain("parent-only");
    expect(JSON.stringify(requests.at(-1)?.messages)).toContain(
      "This session was forked from a previous session message.",
    );
    expect(await readFile(path(sessionId), "utf8")).toBe(original);
    expect(await readFile(childFile, "utf8")).toContain("child-only");
    const cache = new DatabaseSync(dbPath);
    cache
      .prepare(
        "update part set data=json_set(data,'$.text','stale projection') where session_id=? and json_extract(data,'$.type')='text'",
      )
      .run(forkedSessionId);
    cache.close();
    const rebuilt = await createSqliteSessionStore({ dbPath });
    try {
      const history = JSON.stringify(await rebuilt.messages({ sessionID: forkedSessionId }));
      expect(history).toContain("child-only");
      expect(history).not.toContain("stale projection");
    } finally {
      rebuilt.close();
    }
    await writeFile(childFile, "corrupt");
    const cold = await createSqliteSessionStore({ dbPath });
    try {
      await expect(cold.messages({ sessionID: forkedSessionId })).rejects.toThrow(/Pi/);
    } finally {
      cold.close();
    }
    expect(await readFile(childFile, "utf8")).toBe("corrupt");
  } finally {
    await parent.close();
    store.close();
    await rm(cwd, { recursive: true, force: true });
  }
}, 30000);

it("compacts via Pi, restores the checkpoint and reuses the original tree after rewind", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "pi-compact-"));
  const dbPath = join(cwd, "history.sqlite");
  const sessionId = createSessionId("compact-tree");
  await writeFile(join(process.env.PI_CODING_AGENT_DIR!, "settings.json"), '{"compaction":{"keepRecentTokens":8}}');
  const file = join(dbPath + ".pi-sessions", sessionId + ".jsonl");
  const requests: ModelRequest[] = [];
  let store = await createSqliteSessionStore({ dbPath });
  const open = (resume = false) =>
    createRegistryBackedTestApp({
      sessionId,
      ...historyOptions(cwd, store),
      resume,
      modelAdapter: fixture(requests, (i) =>
        i === 3
          ? textStream("partial").replace("end_turn", "max_tokens")
          : textStream(i === 4 ? "pi-checkpoint" : "answer-" + i),
      ),
    });
  let app = await open();
  try {
    await app.submitPrompt("old-input " + "retired context ".repeat(10), { intent: intent("one") });
    const prefix = await store.messages({ sessionID: sessionId });
    await app.submitPrompt("next-input " + "retained context ".repeat(10), { intent: intent("two") });
    const compact = (id: string) =>
      app.submitPrompt("/compact keep names", { intent: { ...intent(id), kind: "compact" } });
    await expect(compact("short")).rejects.toThrow();
    const read = () => SessionManager.open(file);
    expect(read().getBranch().some((e) => e.type === "compaction")).toBe(false);
    await compact("full");
    const prompt = JSON.stringify(requests[3].messages);
    expect(prompt).toContain("old-input");
    expect(prompt).toContain("Additional focus: keep names");
    const pi = read();
    const checkpoint = pi.getBranch().find((e) => e.type === "compaction");
    expect(checkpoint?.summary).toContain("pi-checkpoint");
    expect(pi.getEntry(checkpoint!.firstKeptEntryId)).toBeDefined();
    expect(JSON.stringify(pi.buildSessionContext().messages)).not.toContain("old-input");
    await app.close();
    store.close();
    store = await createSqliteSessionStore({ dbPath });
    app = await open(true);
    await app.submitPrompt("continue", { intent: intent("continue") });
    const body = JSON.stringify(requests.at(-1)?.messages);
    expect(body).toContain("pi-checkpoint");
    expect(body).not.toContain("old-input");
    const rows = await store.messages({ sessionID: sessionId });
    const last = rows.at(-1)!.info.id;
    const messageIds = () =>
      read()
        .getBranch()
        .flatMap((e) => (e.type === "message" ? [e.id] : []));
    const branch = messageIds();
    await store.setRevert({
      sessionID: sessionId,
      revert: {
        kind: "conversation_rewind",
        messageID: last,
        targetMessageID: last,
        branchCutAfterMessageID: last,
        keptMessageIDs: prefix.map((m) => m.info.id),
      },
    });
    const cut = read();
    expect(cut.getBranch().some((e) => e.type === "compaction")).toBe(false);
    expect(cut.getEntries().some((e) => e.type === "compaction")).toBe(true);
    expect(JSON.stringify(cut.buildSessionContext().messages)).toContain("old-input");
    await app.close();
    store.close();
    const cache = new DatabaseSync(dbPath);
    cache.prepare("delete from part where session_id=?").run(sessionId);
    cache.prepare("delete from message where session_id=?").run(sessionId);
    cache.close();
    store = await createSqliteSessionStore({ dbPath });
    await store.clearRevert(sessionId);
    expect(messageIds()).toEqual(branch);
    expect(read().getEntries().filter((entry) => entry.type === "compaction")).toEqual([checkpoint]);
    app = await open(true);
    await app.submitPrompt("incremental context ".repeat(12), { intent: intent("material") });
    const firstSummaryRequest = requests.length;
    await compact("incremental");
    const update = requests.slice(firstSummaryRequest).map(({ messages }) => JSON.stringify(messages)).find((body) => body.includes("<previous-summary>")) ?? "";
    expect(update.match(/pi-checkpoint/g)).toHaveLength(1);
  } finally {
    await app.close();
    store.close();
    await rm(join(process.env.PI_CODING_AGENT_DIR!, "settings.json"), { force: true });
    await rm(cwd, { recursive: true, force: true });
  }
}, 30000);

it.each(["automatic", "reactive"])(
  "keeps the recent Pi tail on %s compaction and remaps checkpoints across forks",
  async (mode) => {
    const reactive = mode === "reactive";
    const cwd = await mkdtemp(join(tmpdir(), "pi-auto-"));
    await writeFile(join(process.env.PI_CODING_AGENT_DIR!, "settings.json"), '{"compaction":{"keepRecentTokens":12}}');
    const dbPath = join(cwd, "history.sqlite");
    const store = await createSqliteSessionStore({ dbPath });
    const requests: ModelRequest[] = [];
    const app = await createRegistryBackedTestApp({
      ...historyOptions(cwd, store),
      runtimeConfig: {
        workingDirectory: cwd,
        compact: { contextWindow: 60000, bufferTokens: 1000 },
      },
      modelAdapter: fixture(requests, (i) => {
        if (reactive && i === 3) {
          const message = "prompt is too long: 61000 tokens > 60000 maximum";
          const error = { type: "invalid_request_error", message };
          return Response.json({ type: "error", error }, { status: 400 });
        }
        if (i === 2)
          return textStream("keep-recent").replace(
            /"input_tokens":\d+/,
            reactive ? '"input_tokens":20' : '"input_tokens":59500',
          );
        const body = JSON.stringify(requests.at(-1)?.messages);
        return textStream(/<conversation>|Create a concise checkpoint/.test(body)
          ? ["auto-checkpoint", ...["keep-recent", "recent-input"].filter((word) => body.includes(word))].join(" ")
          : "answer-" + i);
      }),
    });
    const read = (id: string) => SessionManager.open(join(dbPath + ".pi-sessions", id + ".jsonl"));
    const rows = () => store.messages({ sessionID: app.sessionId });
    try {
      await app.submitPrompt("older", { intent: intent("one") });
      const first = (await rows()).findLast((m) => m.info.role === "assistant")!;
      await app.submitPrompt("middle", { intent: intent("two") });
      await app.submitPrompt("recent-input", { intent: intent("three") });
      const summaryCount = requests.filter((request) =>
        /<conversation>|Create a concise checkpoint/.test(JSON.stringify(request.messages))).length;
      expect(summaryCount).toBeGreaterThan(0);
      expect(requests.length - summaryCount).toBe(reactive ? 4 : 3);
      expect(JSON.stringify(requests.at(-1)?.messages)).toContain("auto-checkpoint");
      const parent = read(app.sessionId);
      const checkpoint = parent.getBranch().find((e) => e.type === "compaction")!;
      expect(checkpoint.summary).toContain("auto-checkpoint");
      expect(parent.getEntry(checkpoint.firstKeptEntryId)).toBeDefined();
      const context = JSON.stringify(parent.buildSessionContext().messages);
      expect(context).toContain("keep-recent");
      expect(context).toContain("recent-input");
      expect(context).not.toContain("older");
      const fork = async (boundary: typeof first) => {
        const child = await app.runtime.forkStableConversationAtMessage(forkInput(boundary));
        return read(child.forkedSessionId);
      };
      const before = await fork(first);
      expect(before.getBranch().some((e) => e.type === "compaction")).toBe(false);
      const after = await fork((await rows()).findLast((m) => m.info.role === "assistant" && m.info.anchor)!);
      const mapped = after.getBranch().find((e) => e.type === "compaction")!;
      expect(mapped.firstKeptEntryId).not.toEqual(checkpoint.firstKeptEntryId);
      expect(after.getEntry(mapped.firstKeptEntryId)).toBeDefined();
      expect(JSON.stringify(after.buildSessionContext().messages)).toContain("keep-recent");
    } finally {
      await app.close();
      store.close();
      await rm(join(process.env.PI_CODING_AGENT_DIR!, "settings.json"), { force: true });
      await rm(cwd, { recursive: true, force: true });
    }
  },
  30000,
);
