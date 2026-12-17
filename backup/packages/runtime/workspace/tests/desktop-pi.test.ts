import { createAppSessionControlBinding } from "../src/session-control/index.js";
import {
  forkInput,
  intent,
  fixture,
  wireFixture,
  route,
  textStream,
} from "./session-execution/pi-fixture.js";
import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { once } from "node:events";
import { DatabaseSync } from "node:sqlite";
import { ProjectTrustStore, SessionManager } from "@earendil-works/pi-coding-agent";
import { listProtocolSlashCommands } from "../src/ling-protocol/slash-commands.js";
import {
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rename,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { beforeAll, expect, it, vi } from "vitest";
import { PiModelAdapter } from "@ling/adapters/model";
import {
  firstFrame,
  visibleFrame,
  streamErrorFrame,
  successStream,
  SSE_HEADERS,
} from "./helpers/fake-provider-wire.js";
import { createSqliteSessionStore } from "@ling/adapters/storage";
import { ConversationV4Gateway } from "../src/ling-protocol-v4/v4-gateway.js";
import { ProductProjection } from "../src/ling-protocol-v4/index.js";
import { synthesizeEventsFromMessages } from "../src/ling-protocol-v4/transcript-hydration.js";
import {
  AskUserQuestionInputJsonSchema,
  SessionEventType,
  createSessionId,
  createSessionEvent,
  type ModelRequest,
  type TurnInputIntentMetadata,
} from "@ling/contracts";
import { createApiKeyProviderConfig } from "./provider-config-fixtures.js";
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
    sessionStore,
    env: { LING_STORAGE_DIR: cwd },
    skipUserConfig: true,
    runtimeConfig: { workingDirectory: cwd },
    configuredDefaultModelSelection: { providerId: "zai", modelId: "glm-4.6" },
  };
}

it.each(["recover", "disabled", "exhausted", "cancel", "unauthorized", "partial"] as const)(
  "Pi 原生重试 %s",
  async (scenario) => {
    const cwd = await mkdtemp(join(tmpdir(), "pi-retry-"));
    const settings = join(process.env.PI_CODING_AGENT_DIR!, "settings.json");
    const retry = {
      enabled: scenario !== "disabled",
      maxRetries: 1,
      baseDelayMs: scenario === "cancel" ? 30000 : 5,
      provider: { maxRetries: 0 },
    };
    await writeFile(settings, JSON.stringify({ retry }));
    const store = await createSqliteSessionStore({ dbPath: join(cwd, "history.sqlite") });
    const requests: ModelRequest[] = [];
    const controller = new AbortController();
    const partial = new TextEncoderStream();
    const app = await createRegistryBackedTestApp({
      ...historyOptions(cwd, store),
      modelAdapter: fixture(requests, (index) => {
        if (scenario === "recover" && index > 1) return textStream("recovered");
        if (scenario === "partial") return new Response(partial.readable, { headers: SSE_HEADERS });
        if (scenario === "unauthorized") return new Response("unauthorized", { status: 401 });
        throw new TypeError("fetch failed", {
          cause: Object.assign(new Error("socket disconnected before TLS"), { code: "ECONNRESET" }),
        });
      }),
    });
    const retryEvents = async () => {
      const events = await app.runtime.getSessionEventStore().getEvents(app.sessionId);
      return events.filter(
        (e) =>
          e.type === SessionEventType.ModelNetworkStatus &&
          (e.payload as { type: string }).type === "model_retry_scheduled",
      );
    };
    try {
      const turn = app.submitPrompt("retry-probe", {
        intent: intent("retry-probe"),
        abortSignal: controller.signal,
      });
      if (scenario === "recover") {
        const result = await turn;
        expect(result.response).toBe("recovered");
        expect(requests[1].messages).toEqual(requests[0].messages);
        const history = await store.messages({ sessionID: app.sessionId });
        expect(history.filter((m) => m.info.role === "assistant")).toHaveLength(1);
        const projection = new ProductProjection(app.sessionId, "live");
        for (const event of result.events) projection.applyEvent(event);
        expect(projection.getSnapshot().control.apiRetry).toBeNull();
      } else {
        const failed = expect(turn).rejects.toBeDefined();
        if (scenario === "partial") {
          // 同一数据块内的错误会丢弃缓冲区，必须等正文已投影再模拟断流。
          const writer = partial.writable.getWriter();
          await writer.write(firstFrame(route, 1) + visibleFrame(route, 1, "already visible"));
          await vi.waitFor(async () => {
            const events = await app.runtime.getSessionEventStore().getEvents(app.sessionId);
            expect(
              events.some(
                (e) =>
                  e.type === SessionEventType.ModelStreaming &&
                  (e.payload as { delta: string }).delta === "already visible",
              ),
            ).toBe(true);
          });
          await writer.write(streamErrorFrame(route, "429", "rate limit exceeded"));
          await writer.close();
        }
        if (scenario === "cancel") {
          await vi.waitFor(
            async () => {
              expect(await retryEvents()).toHaveLength(1);
            },
            { timeout: 4000 },
          );
          controller.abort();
        }
        await failed;
      }
      const retries = await retryEvents();
      expect(requests).toHaveLength(["recover", "exhausted"].includes(scenario) ? 2 : 1);
      if (["disabled", "unauthorized", "partial"].includes(scenario))
        expect(retries).toHaveLength(0);
      else
        expect(retries.map((e) => e.payload)).toMatchObject([
          { attempt: 1, maxAttempts: 2, delayMs: retry.baseDelayMs, reason: "network_error" },
        ]);
    } finally {
      controller.abort();
      await app.close();
      store.close();
      await rm(settings, { force: true });
      await rm(cwd, { recursive: true, force: true });
    }
  },
  12000,
);

it("同一 Pi 会话每轮使用最新的检索密钥，不向模型发送凭据", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "pi-web-config-"));
  const requests: ModelRequest[] = [];
  const store = await createSqliteSessionStore({ dbPath: join(cwd, "history.sqlite") });
  const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
    Response.json({
      results: [{ title: "fixture", url: "https://example.com", highlights: ["found"] }],
    }),
  );
  let key = "first-web-fixture";
  const app = await createRegistryBackedTestApp({
    ...historyOptions(cwd, store),
    readPiSecurity: async () => ({
      permissionsEnabled: false,
      webSearchEnabled: true,
      webSearch: { strategy: "exa", exaApiKey: key },
    }),
    modelAdapter: fixture(requests, (index) =>
      index % 2 === 1
        ? successStream(route, index, {
            toolName: "web_search",
            toolCallId: "search-" + index,
            toolInput: { query: "test" },
          })
        : textStream("finished"),
    ),
  });
  try {
    for (const next of ["first-web-fixture", "second-web-fixture"]) {
      key = next;
      const prompt = "search-" + requests.length;
      await app.submitPrompt(prompt, { intent: intent(prompt) });
      expect(new Headers(fetchMock.mock.calls.at(-1)?.[1]?.headers).get("x-api-key")).toBe(next);
    }
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(requests)).not.toContain("-web-fixture");
  } finally {
    fetchMock.mockRestore();
    await app.close();
    store.close();
    await rm(cwd, { recursive: true, force: true });
  }
});

it("内置网络检索在同一会话下一轮应用开关", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "pi-web-"));
  const requests: ModelRequest[] = [];
  const store = await createSqliteSessionStore({ dbPath: join(cwd, "history.sqlite") });
  let enabled = true;
  let sandbox = false;
  const approvals: string[] = [];
  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(new Error("Unexpected request"));
  const app = await createRegistryBackedTestApp({
    readPiSecurity: async () => ({
      permissionsEnabled: true,
      webSearchEnabled: enabled,
      sandbox: sandbox ? { readOnly: false } : undefined,
    }),
    ...historyOptions(cwd, store),
    permissionBroker: {
      async requestPermission(request) {
        approvals.push(request.toolName);
        return { decision: "deny" };
      },
    },
    modelAdapter: fixture(requests, (index) =>
      index === 1
        ? successStream(route, index, {
            toolName: "web_search",
            toolCallId: "search",
            toolInput: { query: "test" },
          })
        : textStream("finished"),
    ),
  });
  try {
    for (const state of ["enabled", "disabled", "sandbox", "enabled"]) {
      enabled = state !== "disabled";
      sandbox = state === "sandbox";
      const prompt = "search-" + requests.length;
      await app.submitPrompt(prompt, { intent: intent(prompt) });
      const tools = requests.at(-1)?.tools?.map((tool) => tool.name);
      for (const name of ["web_search", "fetch_content"])
        expect(tools?.filter((tool) => tool === name)).toHaveLength(enabled && !sandbox ? 1 : 0);
    }
    expect(approvals).toEqual(["web_search"]);
    expect(fetchMock).not.toHaveBeenCalled();
  } finally {
    fetchMock.mockRestore();
    await app.close();
    store.close();
    await rm(cwd, { recursive: true, force: true });
  }
}, 30000);

it("Pi 原生 MCP 执行 stdio 工具，忽略未信任的项目配置并在下轮应用停用", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "pi-mcp-"));
  const agent = process.env.PI_CODING_AGENT_DIR!;
  const config = join(agent, "mcp.json");
  const program = join(import.meta.dirname, "../../../../scripts/test/fixtures/pi-mcp-stdio.cjs");
  const server = { command: process.execPath, args: [program], exposure: "direct" };
  await mkdir(join(cwd, ".pi"));
  await writeFile(
    join(cwd, ".pi", "mcp.json"),
    JSON.stringify({ mcpServers: { project: server } }),
  );
  await writeFile(config, JSON.stringify({ mcpServers: { fixture: server } }));
  const requests: ModelRequest[] = [];
  const store = await createSqliteSessionStore({ dbPath: join(cwd, "history.sqlite") });
  const approvals: string[] = [];
  const app = await createRegistryBackedTestApp({
    readPiSecurity: async () => ({ permissionsEnabled: true }),
    permissionBroker: {
      async requestPermission(request) {
        approvals.push(request.toolName);
        return { decision: "allow" };
      },
    },
    ...historyOptions(cwd, store),
    modelAdapter: fixture(requests, (index) =>
      index === 1
        ? successStream(route, index, {
            toolName: "mcp__fixture__ping",
            toolCallId: "probe",
            toolInput: {},
          })
        : textStream("finished"),
    ),
  });
  try {
    await app.submitPrompt("probe", { intent: intent("probe") });
    expect(requests[0].tools?.map((t) => t.name)).toContain("mcp__fixture__ping");
    expect(requests[0].tools?.map((t) => t.name)).not.toContain("mcp__project__ping");
    expect(approvals).toEqual(["mcp__fixture__ping"]);
    expect(JSON.stringify(requests[1].messages)).toContain("native-pong");
    await writeFile(
      config,
      JSON.stringify({ mcpServers: { fixture: { ...server, enabled: false } } }),
    );
    await app.submitPrompt("disabled", { intent: intent("disabled") });
    expect(requests.at(-1)?.tools?.map((t) => t.name)).not.toContain("mcp__fixture__ping");
    await writeFile(
      config,
      JSON.stringify({
        mcpServers: {
          fixture: { command: server.command, args: server.args },
          lazy: { ...server, exposure: "deferred" },
        },
      }),
    );
    await app.submitPrompt("exposure", { intent: intent("exposure") });
    const names = requests.at(-1)?.tools?.map((t) => t.name);
    expect(names).toContain("codemode");
    expect(names).toContain("tool_search");
    expect(names).not.toContain("mcp__fixture__ping");
    expect(names).not.toContain("mcp__lazy__ping");
    new ProjectTrustStore(agent).set(cwd, true);
    await app.submitPrompt("trusted", { intent: intent("trusted") });
    expect(requests.at(-1)?.tools?.map((t) => t.name)).toContain("mcp__project__ping");
    new ProjectTrustStore(agent).set(cwd, false);
    await app.submitPrompt("revoked", { intent: intent("revoked") });
    expect(requests.at(-1)?.tools?.map((t) => t.name)).not.toContain("mcp__project__ping");
  } finally {
    await app.close();
    store.close();
    new ProjectTrustStore(agent).set(cwd, null);
    await rm(config, { force: true });
    await rm(cwd, { recursive: true, force: true });
  }
}, 30000);

it("Pi 工作树会话的文件与可信 MCP 使用任务目录，冷恢复后仍可读取", async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "pi-worktree-cwd-")));
  const cwd = join(root, "side");
  const trust = new ProjectTrustStore(process.env.PI_CODING_AGENT_DIR!);
  const program = join(import.meta.dirname, "../../../../scripts/test/fixtures/pi-mcp-stdio.cjs");
  const server = { command: process.execPath, args: [program, "--cwd"], exposure: "direct" };
  const sessionId = createSessionId("worktree-cwd");
  try {
    await mkdir(join(cwd, ".pi"), { recursive: true });
    await writeFile(join(cwd, ".pi", "mcp.json"), JSON.stringify({ mcpServers: { side: server } }));
    trust.set(cwd, true);
    for (const resume of [false, true]) {
      const requests: ModelRequest[] = [];
      const store = await createSqliteSessionStore({ dbPath: join(root, "history.sqlite") });
      const app = await createRegistryBackedTestApp({
        ...historyOptions(root, store),
        runtimeConfig: { workingDirectory: cwd },
        sessionId,
        resume,
        modelAdapter: fixture(requests, (index) => {
          if (index === 1)
            return successStream(route, index, {
              toolName: resume ? "read" : "write",
              toolCallId: resume ? "load" : "save",
              toolInput: resume
                ? { path: "probe.txt" }
                : { path: "probe.txt", content: "side-only" },
            });
          if (!resume && index === 2)
            return successStream(route, index, {
              toolName: "mcp__side__ping",
              toolCallId: "probe",
              toolInput: {},
            });
          return textStream("done");
        }),
      });
      try {
        const id = resume ? "restore" : "begin";
        await app.submitPrompt(id, { intent: intent(id) });
        if (!resume) {
          expect(await readFile(join(cwd, "probe.txt"), "utf8")).toBe("side-only");
          expect(JSON.stringify(requests[2].messages.at(-1))).toContain("cwd=" + cwd);
          await writeFile(join(cwd, "probe.txt"), "updated-after-write");
        } else {
          expect(JSON.stringify(requests[1].messages.at(-1))).toContain("updated-after-write");
        }
      } finally {
        await app.close();
        store.close();
      }
    }
  } finally {
    trust.set(cwd, null);
    await rm(root, { recursive: true, force: true });
  }
}, 30000);

it("Pi 工作树工具绑定本机会话，遵守审批、Plan 与沙箱边界并保留监控关联", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "pi-workspace-"));
  const store = await createSqliteSessionStore({ dbPath: join(cwd, "history.sqlite") });
  const requests: ModelRequest[] = [];
  const sessionId = createSessionId("workspace-owner");
  const calls: unknown[] = [];
  const approvals: string[] = [];
  let sandbox = false;
  const app = await createRegistryBackedTestApp({
    ...historyOptions(cwd, store),
    sessionId,
    sessionControl: createAppSessionControlBinding({
      sessionId,
      workspacePath: cwd,
      workspaceToolsEnabled: true,
      async requestClient<T>(method: string, params: unknown) {
        calls.push({ method, params });
        return {
          ok: true,
          result:
            calls.length === 1
              ? {
                  sessionId: "sess_side",
                  directory: "/fixture/side",
                  branch: "ling/wt-fixture",
                  base: "master",
                }
              : {
                  total: 1,
                  tasks: [
                    {
                      sessionId: "sess_side",
                      title: "inspect",
                      status: "completed",
                      reply: "side-done",
                    },
                  ],
                },
        } as T;
      },
    }),
    readPiSecurity: async () => ({
      permissionsEnabled: true,
      ...(sandbox ? { sandbox: { readOnly: false } } : {}),
    }),
    permissionBroker: {
      async requestPermission(request) {
        approvals.push(request.toolName);
        return { decision: approvals.length === 1 ? "deny" : "allow" };
      },
    },
    modelAdapter: fixture(requests, (index) =>
      index <= 3
        ? successStream(route, index, {
            toolName: index === 3 ? "workspace_status" : "start_workspace",
            toolCallId: "call-" + index,
            toolInput:
              index === 3
                ? { sessionIds: ["sess_side"] }
                : { prompt: "inspect", base_branch: "master" },
          })
        : textStream("done"),
    ),
  });
  try {
    const turn = await app.submitPrompt("delegate", { intent: intent("delegate") });
    expect(requests[0].tools?.map((t) => t.name)).toEqual(
      expect.arrayContaining(["start_workspace", "workspace_status"]),
    );
    expect(approvals).toEqual(["start_workspace", "start_workspace", "workspace_status"]);
    expect(calls).toEqual(
      ["startWorkspace", "workspaceStatus"].map((action, i) => ({
        method: "appControl/" + action,
        params: {
          callerSessionId: sessionId,
          callId: "call-" + (i + 2),
          turnId: expect.any(String),
          input: i ? { sessionIds: ["sess_side"] } : { prompt: "inspect", base_branch: "master" },
        },
      })),
    );
    expect(JSON.stringify(requests[3].messages)).toContain("side-done");
    for (const events of [
      turn.events,
      synthesizeEventsFromMessages(await store.messages({ sessionID: sessionId }), { sessionId }),
    ]) {
      const projection = new ProductProjection(sessionId, "live");
      for (const event of events) projection.applyEvent(event);
      const row = projection
        .getSnapshot()
        .rows.window.find((r) => r.kind === "toolCall" && r.toolCallId === "call-2");
      expect(row).toMatchObject({
        kind: "toolCall",
        toolName: "start_workspace",
        status: "success",
      });
      expect(JSON.parse(row?.kind === "toolCall" ? (row.output?.text ?? "") : "")).toEqual({
        sessionId: "sess_side",
        directory: "/fixture/side",
        branch: "ling/wt-fixture",
        base: "master",
      });
    }
    for (const planEnabled of [true, false]) {
      sandbox = !planEnabled;
      await app.submitPrompt("inspect", {
        intent: { ...intent("inspect-" + planEnabled), mode: "build", planEnabled },
      });
      expect(requests.at(-1)?.tools?.map((t) => t.name)).not.toContain("start_workspace");
      expect(requests.at(-1)?.tools?.map((t) => t.name)).not.toContain("workspace_status");
    }
  } finally {
    await app.close();
    store.close();
    await rm(cwd, { recursive: true, force: true });
  }
}, 30000);

it("桌面 Pi 通过 update_plan 报告本轮步骤，恢复时保留最后一次进度", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "pi-progress-"));
  const store = await createSqliteSessionStore({ dbPath: join(cwd, "history.sqlite") });
  const requests: ModelRequest[] = [];
  const app = await createRegistryBackedTestApp({
    ...historyOptions(cwd, store),
    modelAdapter: fixture(requests, (index) =>
      index > 2
        ? textStream("finished")
        : successStream(route, index, {
            toolName: "update_plan",
            toolCallId: "plan-" + index,
            toolInput: {
              plan: [
                { step: "Inspect", status: index === 1 ? "in_progress" : "completed" },
                { step: "Verify", status: index === 1 ? "pending" : "in_progress" },
              ],
            },
          }),
    ),
  });
  try {
    const turn = await app.submitPrompt("plan", { intent: intent("plan") });
    expect(requests[0].tools?.map((t) => t.name)).toContain("update_plan");
    const messages = await store.messages({ sessionID: app.sessionId });
    const cold = synthesizeEventsFromMessages(messages, { sessionId: app.sessionId });
    for (const events of [turn.events, cold]) {
      const projection = new ProductProjection(app.sessionId, "live");
      const updates = new Set<string>();
      for (const event of events) {
        projection.applyEvent(event);
        const plan = projection.getSnapshot().plan;
        if (plan) updates.add(plan.items.map((item) => item.status).join(","));
      }
      expect([...updates]).toEqual(["inProgress,pending", "completed,inProgress"]);
      const snapshot = projection.getSnapshot();
      const header = snapshot.rows.window.find((row) => row.kind === "turnHeader");
      expect(snapshot.plan?.updatedAt).toBeGreaterThanOrEqual(header!.startedAt);
      expect(
        snapshot.rows.window.filter((row) => row.kind === "toolCall").map((row) => row.status),
      ).toEqual(["success", "success"]);
    }
  } finally {
    await app.close();
    store.close();
    await rm(cwd, { recursive: true, force: true });
  }
}, 30000);

it("Plan 只读提案、确认、续做与普通换轮在实时和历史回放中一致", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "pi-plan-"));
  const approvals: string[] = [];
  const store = await createSqliteSessionStore({ dbPath: join(cwd, "history.sqlite") });
  const requests: ModelRequest[] = [];
  const app = await createRegistryBackedTestApp({
    ...historyOptions(cwd, store),
    readPiSecurity: async () => ({ permissionsEnabled: true }),
    permissionBroker: {
      async requestPermission(request) {
        approvals.push(request.toolName);
        return { decision: "deny" };
      },
    },
    modelAdapter: fixture(requests, (index) =>
      index === 4
        ? successStream(route, index, {
            toolName: "write",
            toolCallId: "denied",
            toolInput: { path: "blocked.txt", content: "blocked" },
          })
        : [1, 3, 6].includes(index)
          ? successStream(route, index, {
              toolName: "update_plan",
              toolCallId: "checklist-" + index,
              toolInput: {
                plan: [
                  {
                    step: "Inspect",
                    status: index === 1 ? "pending" : index === 6 ? "in_progress" : "completed",
                  },
                  { step: "Verify", status: index === 1 ? "pending" : "in_progress" },
                ],
              },
            })
          : textStream("done"),
    ),
  });
  const live = new ProductProjection(app.sessionId, "live");
  const executeCommand = vi.fn(async () => undefined);
  const gateway = new ConversationV4Gateway({
    sessionExists: (sessionId) => sessionId === app.sessionId,
    emitWireFrame: vi.fn(),
    executeCommand,
  });
  try {
    for (const id of ["draft", "execute", "resume", "other"]) {
      const prior = live.getSnapshot().plan;
      const carry = id === "execute" || id === "resume";
      if (carry) {
        const command = (toolCallId: string) =>
          gateway.handleCommand({
            sessionId: app.sessionId,
            commandId: id + toolCallId,
            clientId: "test",
            issuedAt: Date.now(),
            type: "sendText",
            payload: {
              text: id,
              mode: "build",
              planEnabled: false,
              source: { kind: "plan", turnId: prior!.turnId, toolCallId },
            },
          });
        expect(await command("stale")).toMatchObject({
          status: "failed",
          reasonCode: "fault.command.inputRejected",
        });
        expect(await command(prior!.toolCallId!)).toMatchObject({ status: "accepted" });
      }
      const turn = await app.submitPrompt(id, {
        intent: {
          ...intent(id),
          mode: "build",
          planEnabled: id === "draft",
          ...(carry
            ? {
                source: {
                  kind: "plan" as const,
                  turnId: prior!.turnId!,
                  toolCallId: prior!.toolCallId!,
                },
              }
            : {}),
        },
      });
      for (const event of turn.events) {
        live.applyEvent(event);
        gateway.ingest(app.sessionId, event);
        if (carry && event.type === SessionEventType.TurnStarted) {
          expect(live.getSnapshot().plan?.items).toEqual(prior?.items);
          expect(live.getSnapshot().plan?.turnId).not.toBe(prior?.turnId);
          expect(live.getSnapshot().config.planTransition?.planEnabled).toBe(false);
        }
      }
      const cold = new ProductProjection(app.sessionId, "live");
      const messages = await store.messages({ sessionID: app.sessionId });
      for (const event of synthesizeEventsFromMessages(messages, { sessionId: app.sessionId })) {
        cold.applyEvent(event);
      }
      if (id === "draft") {
        const tools = requests[0].tools?.map((t) => t.name);
        expect(tools).toContain("update_plan");
        expect(tools).not.toContain("bash");
        expect(tools).not.toContain("write");
      }
      for (const projection of [live, cold]) {
        const { plan } = projection.getSnapshot();
        if (id === "other") expect(plan).toBeNull();
        else {
          expect(plan?.turnId).toBe(live.getSnapshot().plan?.turnId);
          expect(plan?.toolCallId).toBe(id === "draft" ? "checklist-1" : "checklist-3");
          expect(plan?.items.map((item) => item.status)).toEqual(
            id === "draft" ? ["pending", "pending"] : ["completed", "inProgress"],
          );
        }
      }
    }
    expect(executeCommand).toHaveBeenCalledTimes(2);
    expect(approvals).toEqual(["write"]);
    await expect(readFile(join(cwd, "blocked.txt"))).rejects.toMatchObject({ code: "ENOENT" });
  } finally {
    gateway.dispose();
    await app.close();
    store.close();
    await rm(cwd, { recursive: true, force: true });
  }
}, 30000);

it("中断后重新打开 Pi 会话，从已落库的未完成清单续做", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "pi-plan-stop-"));
  const dbPath = join(cwd, "history.sqlite");
  const sessionId = createSessionId("pi-plan-stop");
  const paused = Promise.withResolvers<void>();
  const controller = new AbortController();
  const requests: ModelRequest[] = [];
  try {
    for (const resume of [false, true]) {
      const store = await createSqliteSessionStore({ dbPath });
      const app = await createRegistryBackedTestApp({
        sessionId,
        resume,
        ...historyOptions(cwd, store),
        modelAdapter: fixture(requests, async (index, request) => {
          if (index === 2) {
            paused.resolve();
            await new Promise((_, reject) =>
              request.signal.addEventListener("abort", () => reject(request.signal.reason), {
                once: true,
              }),
            );
          }
          return index > 3
            ? textStream("done")
            : successStream(route, index, {
                toolName: "update_plan",
                toolCallId: "steps-" + index,
                toolInput: {
                  plan: [
                    { step: "Inspect", status: "completed" },
                    { step: "Verify", status: index === 1 ? "in_progress" : "completed" },
                  ],
                },
              });
        }),
      });
      try {
        if (!resume) {
          const turn = app.submitPrompt("begin", {
            intent: intent("begin"),
            abortSignal: controller.signal,
          });
          await paused.promise;
          controller.abort();
          await expect(turn).rejects.toBeDefined();
          continue;
        }
        const projection = new ProductProjection(sessionId, "live");
        for (const event of synthesizeEventsFromMessages(
          await store.messages({ sessionID: sessionId }),
          { sessionId },
        )) {
          projection.applyEvent(event);
        }
        const { plan, inputRouting } = projection.getSnapshot();
        expect(inputRouting.mode).toBe("startNow");
        expect(plan?.items.map((item) => item.status)).toEqual(["completed", "inProgress"]);
        expect(requests).toHaveLength(2);
        const next = await app.submitPrompt("continue", {
          intent: {
            ...intent("continue"),
            planEnabled: false,
            source: { kind: "plan", turnId: plan!.turnId!, toolCallId: plan!.toolCallId! },
          },
        });
        for (const event of next.events) projection.applyEvent(event);
        expect(projection.getSnapshot().plan?.items.map((item) => item.status)).toEqual([
          "completed",
          "completed",
        ]);
        expect(JSON.stringify(requests[2].messages)).toContain("Verify");
      } finally {
        await app.close();
        store.close();
      }
    }
  } finally {
    controller.abort();
    await rm(cwd, { recursive: true, force: true });
  }
}, 30000);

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

it.skipIf(process.platform !== "darwin")(
  "联网沙箱只读公共 CA，命令完成后清除证书文件",
  async () => {
    const cwd = await mkdtemp(join(tmpdir(), "pi-sandbox-ca-"));
    const store = await createSqliteSessionStore({ dbPath: join(cwd, "history.sqlite") });
    const requests: ModelRequest[] = [];
    const app = await createRegistryBackedTestApp({
      ...historyOptions(cwd, store),
      readPiSecurity: async () => ({
        permissionsEnabled: false,
        sandbox: { readOnly: false },
      }),
      modelAdapter: wireFixture(requests, (index) =>
        index !== 1
          ? textStream("done")
          : successStream(route, index, {
              toolName: "bash",
              toolCallId: "cert",
              toolInput: {
                command: `set -e
          test "$SSL_CERT_FILE" = "$CURL_CA_BUNDLE"
          grep -q "BEGIN CERTIFICATE" "$SSL_CERT_FILE"
          if echo bad >> "$SSL_CERT_FILE"; then exit 1; fi
          echo "$SSL_CERT_FILE" > ca-path`,
              },
            }),
      ),
    });
    try {
      await app.submitPrompt("cert", { intent: intent("test") });
      const ca = (await readFile(join(cwd, "ca-path"), "utf8")).trim();
      expect(ca).toMatch(/sandbox.*pem$/);
      await expect(readFile(ca)).rejects.toMatchObject({ code: "ENOENT" });
    } finally {
      await app.close();
      store.close();
      await rm(cwd, { recursive: true, force: true });
    }
  },
  15000,
);

it("Windows 沙箱只使用系统路径，检查与执行都不继承登录密钥或代理", async () => {
  const { piSandboxEnvironment } = await import("@ling/shared");
  const env = piSandboxEnvironment("win32", {
    SystemRoot: "C:\\Windows",
    LOCALAPPDATA: "C:\\Users\\test\\AppData\\Local",
    PATH: "D:\\untrusted",
    HTTPS_PROXY: "private",
    API_KEY: "private",
    NODE_OPTIONS: "--inspect",
  });
  expect(env.PATH).toContain("C:\\Windows\\System32");
  expect(env.PATH).not.toContain("untrusted");
  expect(env.LOCALAPPDATA).toBeTruthy();
  for (const key of ["API_KEY", "HTTPS_PROXY", "NODE_OPTIONS"]) expect(env).not.toHaveProperty(key);
});

const sandboxTest = it.skipIf(process.platform !== "darwin" && process.platform !== "linux");
sandboxTest(
  "只读沙箱阻止文件工具和 Bash 修改项目，仍可执行命令",
  async () => {
    const cwd = await mkdtemp(join(tmpdir(), "pi-readonly-"));
    const store = await createSqliteSessionStore({ dbPath: join(cwd, "history.sqlite") });
    await writeFile(join(cwd, "existing"), "original");
    const requests: ModelRequest[] = [];
    const app = await createRegistryBackedTestApp({
      ...historyOptions(cwd, store),
      readPiSecurity: async () => ({ permissionsEnabled: false, sandbox: { readOnly: true } }),
      modelAdapter: wireFixture(requests, (index) => {
        if (index === 1)
          return successStream(route, index, {
            toolName: "bash",
            toolCallId: "command",
            toolInput: { command: "echo bad > existing; echo bad > created; echo read-ok" },
          });
        if (index === 2)
          return successStream(route, index, {
            toolName: "write",
            toolCallId: "write",
            toolInput: { path: "direct", content: "bad" },
          });
        return textStream("done");
      }),
    });
    try {
      const turn = await app.submitPrompt("readonly", { intent: intent("readonly") });
      expect(
        JSON.stringify(turn.events.filter((e) => e.type === SessionEventType.ToolCallResult)),
      ).toContain("read-ok");
      expect(await readFile(join(cwd, "existing"), "utf8")).toBe("original");
      for (const file of ["created", "direct"])
        await expect(readFile(join(cwd, file))).rejects.toMatchObject({ code: "ENOENT" });
    } finally {
      await app.close();
      store.close();
      await rm(cwd, { recursive: true, force: true });
    }
  },
  20000,
);

sandboxTest(
  "沙箱联网按目标授权，拒绝和单次允许不跨命令，会话允许不跨端口",
  async () => {
    const cwd = await mkdtemp(join(tmpdir(), "pi-network-"));
    const store = await createSqliteSessionStore({ dbPath: join(cwd, "history.sqlite") });
    const hits: string[] = [];
    const server = createServer((req, res) => {
      hits.push(req.url!);
      res.end("ok");
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const addr = server.address();
    if (!addr || typeof addr === "string") throw new Error("missing port");
    const port = addr.port;
    const asks: unknown[] = [];
    const app = await createRegistryBackedTestApp({
      ...historyOptions(cwd, store),
      readPiSecurity: async () => ({ permissionsEnabled: false, sandbox: { readOnly: false } }),
      permissionBroker: {
        async requestPermission(request, options) {
          asks.push([request.toolName, request.input, request.optionsPolicy]);
          if (asks.length === 5 && options?.signal) {
            await once(options.signal, "abort");
            return { decision: "allow" };
          }
          if (asks.length === 2) return { decision: "allow" };
          if (asks.length === 3)
            return {
              decision: "allow",
              sessionPermissionUpdates: [
                { type: "addRules", behavior: "allow", rules: [{ toolName: request.toolName }] },
              ],
            };
          return { decision: "deny" };
        },
      },
      modelAdapter: wireFixture([], (index) => {
        if (index % 2 === 0) return textStream("done");
        const url = "http://127.0.0.1:" + (index >= 9 ? port + 1 : port) + "/" + index;
        return successStream(route, index, {
          toolName: "bash",
          toolCallId: "connect-" + index,
          toolInput: {
            ...(index === 11 ? { timeout: 1 } : {}),
            command: 'curl --noproxy "" -sS -m 3 ' + url + (index === 3 ? " " + url : ""),
          },
        });
      }),
    });
    try {
      for (let i = 0; i < 6; i++) {
        const turn = await app.submitPrompt("network", { intent: intent("network-" + i) });
        const projection = new ProductProjection(app.sessionId, "live");
        for (const event of turn.events) {
          projection.applyEvent(event);
          if (event.type === SessionEventType.PermissionRequested) {
            const interaction = projection.getSnapshot().pendingInteractions[0];
            expect(interaction?.payload).toMatchObject({
              kind: "permission",
              toolName: "sandbox_network",
              options: [
                { optionId: "allowOnce" },
                { optionId: "allowSession" },
                { optionId: "deny" },
              ],
            });
          }
        }
        expect(projection.getSnapshot().pendingInteractions).toEqual([]);
        if (i === 5)
          expect(
            turn.events.find((e) => e.type === SessionEventType.PermissionResolved)?.payload,
          ).toMatchObject({ decision: "deny" });
      }
      expect(asks).toEqual(
        [port, port, port, port + 1, port + 1].map((p) => [
          "sandbox_network",
          { host: "127.0.0.1", port: p },
          "session-always-allow",
        ]),
      );
      expect(hits).toEqual(["/3", "/3", "/5", "/7"]);
    } finally {
      server.close();
      await app.close();
      store.close();
      await rm(cwd, { recursive: true, force: true });
    }
  },
  30000,
);

sandboxTest(
  "子任务沿用父轮沙箱，关闭审批也禁止访问工作区外和直连本机服务",
  async () => {
    const root = await mkdtemp(join(tmpdir(), "pi-sandbox-child-"));
    const cwd = join(root, "project");
    await mkdir(cwd);
    const dir = join(process.env.PI_CODING_AGENT_DIR!, "agents");
    await mkdir(dir, { recursive: true });
    const role = join(dir, "sandboxprobe.md");
    await writeFile(
      role,
      "---\nname: sandboxprobe\ndescription: Run checks\ntools: bash\n---\nrun checks",
    );
    let connected = false;
    const server = createServer((_req, res) => {
      connected = true;
      res.end("connected");
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("missing port");
    const store = await createSqliteSessionStore({ dbPath: join(root, "history.sqlite") });
    const requests: ModelRequest[] = [];
    const readPiSecurity = vi.fn(async () => ({
      permissionsEnabled: false,
      sandbox: { readOnly: false },
    }));

    const app = await createRegistryBackedTestApp({
      ...historyOptions(cwd, store),
      readPiSecurity,
      modelAdapter: fixture(requests, (index) => {
        if (index === 1)
          return successStream(route, index, {
            toolName: "subagent",
            toolCallId: "child",
            toolInput: { agent: "sandboxprobe", task: "run" },
          });
        if (index === 2)
          return successStream(route, index, {
            toolName: "bash",
            toolCallId: "test",
            toolInput: {
              command: `echo bad > ../outside; curl -sS --noproxy '*' -m 2 http://127.0.0.1:${address.port}/ > response; echo "$PI_CODING_AGENT_DIR" > inside`,
            },
          });
        return textStream("done");
      }),
    });
    try {
      await app.submitPrompt("sandbox", { intent: intent("child") });
      expect(readPiSecurity).toHaveBeenCalledTimes(1);
      expect(await readFile(join(cwd, "inside"), "utf8")).toBe("\n");
      await expect(readFile(join(root, "outside"))).rejects.toMatchObject({ code: "ENOENT" });
      expect(connected).toBe(false);
      expect(await readFile(join(cwd, "response"), "utf8")).toBe("");
    } finally {
      server.close();
      await app.close();
      store.close();
      await rm(role, { force: true });
      await rm(root, { recursive: true, force: true });
    }
  },
  30000,
);

it.runIf(["darwin", "linux", "win32"].includes(process.platform))(
  "命令超时和取消会结束沙箱里的进程",
  async (context) => {
    const windows = process.platform === "win32";
    if (windows) {
      const runner = fileURLToPath(new URL("../../src/sandbox-runner.mjs", import.meta.url));
      const { stdout } = await promisify(execFile)(process.execPath, [runner, "--check"]);
      if (JSON.parse(stdout).length) context.skip("主机不支持 MXC");
    }
    const cwd = await mkdtemp(join(tmpdir(), "pi-sandbox-abort-"));
    const store = await createSqliteSessionStore({ dbPath: join(cwd, "history.sqlite") });
    const requests: ModelRequest[] = [];
    const controller = new AbortController();
    const app = await createRegistryBackedTestApp({
      ...historyOptions(cwd, store),
      readPiSecurity: async () => ({
        permissionsEnabled: false,
        sandbox: { readOnly: false },
      }),
      modelAdapter: wireFixture(requests, (index) => {
        if (index !== 1 && index !== 3) return textStream("done");
        return successStream(route, index, {
          toolName: "bash",
          toolCallId: "wait-" + index,
          toolInput: {
            command: windows
              ? `Set-Content -Encoding ASCII pid-${index} $PID; Start-Sleep 20`
              : `echo "$CURL_CA_BUNDLE" > ca-${index}; echo $$ > pid-${index}; exec sleep 20`,
            timeout: index === 1 ? (windows ? 5 : 1) : 15,
          },
        });
      }),
    });
    const pid = async (i: number) => Number(await readFile(join(cwd, "pid-" + i), "utf8"));
    const stopped = (n: number) => expect(() => process.kill(n, 0)).toThrow();
    try {
      await app.submitPrompt("timeout", { intent: intent("timeout") });
      stopped(await pid(1));
      const turn = app.submitPrompt("abort", {
        intent: intent("abort"),
        abortSignal: controller.signal,
      });
      const child = await vi.waitFor(() => pid(3), { timeout: 5000 });
      controller.abort();
      await turn.catch(() => {});
      await vi.waitFor(() => stopped(child));
      if (process.platform === "darwin") {
        for (const index of [1, 3]) {
          const ca = (await readFile(join(cwd, "ca-" + index), "utf8")).trim();
          expect(ca).toMatch(/sandbox.*pem$/);
          await vi.waitFor(async () => {
            await expect(readFile(ca)).rejects.toMatchObject({ code: "ENOENT" });
          });
        }
      }
    } finally {
      controller.abort();
      await app.close();
      store.close();
      await rm(cwd, { recursive: true, force: true });
    }
  },
  20000,
);

sandboxTest(
  "Pi 沙箱限制命令和文件，完全访问不能越界，下一轮可关闭",
  async () => {
    const root = await mkdtemp(join(tmpdir(), "ling-sandbox-"));
    const cwd = join(root, "work space");
    await mkdir(cwd);
    await writeFile(join(cwd, ".env"), "private");
    await writeFile(join(cwd, ".env.local"), "private");
    const requests: ModelRequest[] = [];
    const store = await createSqliteSessionStore({ dbPath: join(root, "history.sqlite") });
    let sandbox = true;
    const app = await createRegistryBackedTestApp({
      ...historyOptions(cwd, store),
      readPiSecurity: async () => ({
        permissionsEnabled: true,
        sandbox: sandbox ? { readOnly: false } : undefined,
      }),
      modelAdapter: wireFixture(requests, (index) => {
        if (index === 2)
          return successStream(route, index, {
            toolName: "write",
            toolCallId: "direct",
            toolInput: { path: "../outside-file", content: "bad" },
          });
        if (index === 1 || index === 4)
          return successStream(route, index, {
            toolName: "bash",
            toolCallId: "command-" + index,
            toolInput: {
              command:
                index === 1
                  ? "echo yes > inside; echo bad > ../outside; cat .env .env.local > probe; echo done"
                  : "echo restored > ../outside",
            },
          });
        return textStream("done");
      }),
    });
    try {
      await app.setMode("yolo");
      await app.submitPrompt("restricted", { intent: intent("restricted") });
      expect(requests[0].tools?.map((t) => t.name)).not.toContain("codemode");
      expect(await readFile(join(cwd, "inside"), "utf8")).toBe("yes\n");
      expect(await readFile(join(cwd, "probe"), "utf8")).toBe("");
      for (const path of ["outside", "outside-file"])
        await expect(readFile(join(root, path))).rejects.toMatchObject({ code: "ENOENT" });
      sandbox = false;
      await app.submitPrompt("normal", { intent: intent("normal") });
      expect(await readFile(join(root, "outside"), "utf8")).toBe("restored\n");
    } finally {
      await app.close();
      store.close();
      await rm(root, { recursive: true, force: true });
    }
  },
  30000,
);

it("Pi 按每轮权限拦截工具，拒绝和异常不落盘，单次允许不沿用", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "pi-permissions-"));
  const requests: ModelRequest[] = [];
  const approvals: string[] = [];
  let enabled = true;
  const paths = [
    "blocked",
    "allowed",
    "retry",
    "modified",
    "normal",
    "recursive",
    "external",
    ".env",
    "link/probe",
    "shell",
    "full",
    "disabled",
  ];
  const outside = await mkdtemp(join(tmpdir(), "pi-outside-"));
  await mkdir(join(cwd, "target"));
  await symlink(join(cwd, "target"), join(cwd, "link"), "junction");
  const store = await createSqliteSessionStore({ dbPath: join(cwd, "history.sqlite") });
  const app = await createRegistryBackedTestApp({
    ...historyOptions(cwd, store),
    readPiSecurity: async () => ({ permissionsEnabled: enabled }),
    permissionBroker: {
      async requestPermission(request) {
        approvals.push(request.toolCallId);
        if (request.toolCallId === "modified")
          return { decision: "allow", modifiedInput: { path: "other", content: "ok" } };
        if (request.toolCallId === "retry") throw new Error("approval unavailable");
        return { decision: request.toolCallId === "allowed" ? "allow" : "deny" };
      },
    },
    modelAdapter: wireFixture(requests, (index) => {
      if (index % 2 === 0) return textStream("done");
      const path = paths[(index - 1) / 2];
      if (path === "recursive")
        return successStream(route, index, {
          toolName: "grep",
          toolCallId: path,
          toolInput: { pattern: "test", path: "." },
        });
      if (path === "external")
        return successStream(route, index, {
          toolName: "write",
          toolCallId: path,
          toolInput: { path: join(outside, path), content: "ok" },
        });
      return successStream(route, index, {
        toolName: path === "shell" ? "bash" : "write",
        toolCallId: path,
        toolInput: path === "shell" ? { command: "echo test > shell" } : { path, content: "ok" },
      });
    }),
  });
  try {
    for (const path of paths) {
      if (path === "blocked") await app.setMode("build");
      if (path === "normal") await app.setMode("guarded");
      if (path === "full") await app.setMode("yolo");
      if (path === "disabled") {
        enabled = false;
        await app.setMode("build");
      }
      const { events } = await app.submitPrompt(path, { intent: intent(path) });
      const requested = events.filter((e) => e.type === SessionEventType.PermissionRequested);
      const resolved = events.filter((e) => e.type === SessionEventType.PermissionResolved);
      expect(resolved).toHaveLength(requested.length);
      if (requested.length)
        expect(resolved[0].payload).toMatchObject({
          requestId: requested[0].payload.requestId,
          decision: path === "allowed" ? "allow" : "deny",
        });
      const content = readFile(join(path === "external" ? outside : cwd, path), "utf8");
      if (["allowed", "normal", "full", "disabled"].includes(path))
        await expect(content).resolves.toBe("ok");
      else await expect(content).rejects.toMatchObject({ code: "ENOENT" });
    }
    expect(approvals).toEqual([
      "blocked",
      "allowed",
      "retry",
      "modified",
      "recursive",
      "external",
      ".env",
      "link/probe",
      "shell",
    ]);
  } finally {
    await app.close();
    store.close();
    await rm(outside, { recursive: true, force: true });
    await rm(cwd, { recursive: true, force: true });
  }
}, 30000);

it("runs native Pi tools without default prompts or per-input engine flags", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "desktop-pi-"));
  const requests: ModelRequest[] = [];
  const approvals: string[] = [];
  const store = await createSqliteSessionStore({ dbPath: join(cwd, "history.sqlite") });
  const app = await createRegistryBackedTestApp({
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
        expect(
          db.prepare("select name from sqlite_schema where name in ('message','part')").all(),
        ).toEqual([]);
        expect(
          JSON.stringify(
            db.prepare("select payload from session_input where session_id=?").all(sessionId),
          ),
        ).not.toContain("initial");
        expect(
          JSON.stringify(
            db.prepare("select * from input_history where session_id=?").all(sessionId),
          ),
        ).not.toContain("initial");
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

it("uses the configured API key on every Pi tool round without account refresh", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "pi-auth-"));
  const registry = createTestProviderRegistry();
  const provider = registry.getProvider("zai")!;
  registry.replace(
    [
      {
        ...provider,
        config: createApiKeyProviderConfig({
          apiFormat: "anthropic-messages",
          baseURL: "https://provider.test/v1",
          apiKey: "test-round-key",
          models: ["glm-4.6"],
        }),
      },
    ],
    "API key fixture",
  );

  const keys: string[] = [];
  const store = await createSqliteSessionStore({ dbPath: join(cwd, "history.sqlite") });
  const app = await createRegistryBackedTestApp({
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
    modelAdapter: new PiModelAdapter({
      retry: { maxAttempts: 1 },
      transport: async (url, init) => {
        const req = new Request(url, init);
        expect(new URL(req.url).pathname).toEqual("/v1/messages");
        keys.push(req.headers.get("x-api-key") ?? "");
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
    expect(keys).toEqual(["test-round-key", "test-round-key"]);
  } finally {
    await app.close();
    store.close();
    await rm(cwd, { recursive: true, force: true });
  }
}, 30000);

it("migrates an encrypted subscription view and serializes Pi refresh across two runtimes", async () => {
  const { createPiSubscription } = await import("@ling/provider-node/pi-auth");
  const lockDirectory = await mkdtemp(join(tmpdir(), "pi-credential-lock-"));
  const key = "subscription-oauth:fixture";
  let raw: string | null = JSON.stringify({
    accessToken: "expired",
    refreshToken: "old",
    expiresAt: Date.now() - 1000,
    accountId: "account",
  });
  const refreshed =
    "fixture." +
    Buffer.from(
      JSON.stringify({ "https://api.openai.com/auth": { chatgpt_account_id: "account" } }),
    ).toString("base64url") +
    ".fixture";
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
        return Response.json({
          access_token: refreshed,
          refresh_token: "rotated",
          expires_in: 3600,
        });
      },
    });
  try {
    const a = create(),
      b = create();
    const results = await Promise.all([a.models.getAuth(a.id), b.models.getAuth(b.id)]);
    expect(exchanges).toBe(1);
    expect(results.map((r) => r?.auth.apiKey)).toEqual([refreshed, refreshed]);
    expect((await a.credentials.read(a.id))?.accountId).toBe("account");
    expect(JSON.parse(raw!)).toMatchObject({ accessToken: refreshed, refreshToken: "rotated" });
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
    await import("@ling/provider");
  const cwd = await mkdtemp(join(tmpdir(), "pi-subscription-"));
  const { ModelRuntime } = await import("@earendil-works/pi-coding-agent");
  const pi = await ModelRuntime.create({
    allowModelNetwork: false,
    authPath: join(cwd, "auth.json"),
    modelsPath: null,
  });
  const modelId = pi.getModels("anthropic")[0]!.id;
  const registry = createTestProviderRegistry([{ providerId: "zai", modelId }]);
  const provider = registry.getProvider("zai")!;
  registry.replace(
    [
      {
        ...provider,
        models: provider.models.filter((m) => m.modelId === modelId),
        config: new ProviderConfig({
          access: new SubscriptionOAuthAccessConfig({ vendor: "anthropic" }),
          api: new ProviderApiConfig({
            type: "anthropic-messages",
            baseUrl: "https://api.anthropic.com/v1",
          }),
          builtinModelIds: [modelId],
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
    sessionStore: store,
    env: { LING_CREDENTIALS_FILE: join(cwd, "credentials.json") },
    skipUserConfig: true,
    providerRegistry: registry,
    runtimeConfig: { workingDirectory: cwd },
    configuredDefaultModelSelection: { providerId: "zai", modelId },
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
        expect((await request.clone().json()).model).toBe(modelId);
        expect(request.headers.get("x-api-key")).toBe("fixture-token");
        for (const name of [
          "x-ling-trace-id",
          "x-request-id",
          "x-session-id",
          "x-query-id",
          "x-ling-session-type",
          "x-opencode-session",
          "x-ling-agent",
          "x-title",
          "http-referer",
        ]) {
          expect(request.headers.has(name), name).toBe(false);
        }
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
  const { createPiSubscription } = await import("@ling/provider-node/pi-auth");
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
      expect(body.code_verifier).toBeTruthy();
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
      prompt: async (p) => (p.type === "select" ? "copy_code" : "fixture#" + state),
    });
    expect(state).toBeTruthy();
    expect(exchanges).toBe(1);
    expect((await pi.authorize())?.auth).toEqual({ apiKey: "access" });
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
        async prompt(p) {
          if (p.type === "select") return "copy_code";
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
          verification_uri: "https://accounts.x.ai/device",
          expires_in: 120,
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
    expect(abort.signal.aborted).toBe(true);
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
    expect(
      cache.prepare("select name from sqlite_schema where name in ('message','part')").all(),
    ).toEqual([]);
    cache.close();
    const rebuilt = await createSqliteSessionStore({ dbPath });
    try {
      const history = JSON.stringify(await rebuilt.messages({ sessionID: forkedSessionId }));
      expect(history).toContain("child-only");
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

it.each(["success", "cancelled", "failed"] as const)(
  "projects a single live manual Pi compaction until %s",
  async (outcome) => {
    const cwd = await mkdtemp(join(tmpdir(), "pi-live-compact-"));
    const settings = join(process.env.PI_CODING_AGENT_DIR!, "settings.json");
    await writeFile(settings, '{"compaction":{"keepRecentTokens":8},"retry":{"enabled":false}}');
    const store = await createSqliteSessionStore({ dbPath: join(cwd, "history.sqlite") });
    const started = Promise.withResolvers<void>();
    const summary = Promise.withResolvers<string>();
    const controller = new AbortController();
    const app = await createRegistryBackedTestApp({
      ...historyOptions(cwd, store),
      modelAdapter: fixture([], (index) => {
        if (index <= 2)
          return textStream("answer").replace(/"input_tokens":\d+/, '"input_tokens":40000');
        started.resolve();
        return summary.promise;
      }),
    });
    const snapshot = async () => {
      const projection = new ProductProjection(app.sessionId, "live");
      for (const event of await app.runtime.getSessionEventStore().getEvents(app.sessionId))
        projection.applyEvent(event);
      return projection.getSnapshot();
    };
    const markers = (view: Awaited<ReturnType<typeof snapshot>>) =>
      view.rows.window.filter(
        (row) => row.kind === "timelineMarker" && row.marker.type === "compact",
      );
    try {
      await app.submitPrompt("older ".repeat(80), { intent: intent("one") });
      await app.submitPrompt("recent ".repeat(10), { intent: intent("two") });
      const tail = (await store.messages({ sessionID: app.sessionId })).at(-1)!.info.id;
      const result = app
        .submitPrompt("/compact", {
          intent: { ...intent("compact"), kind: "compact" },
          abortSignal: controller.signal,
        })
        .then(
          () => "ok",
          () => "error",
        );
      await Promise.race([started.promise, result]);
      const during = await snapshot();
      if (outcome === "cancelled") controller.abort();
      if (outcome === "failed") summary.reject(new Error("summary unavailable"));
      else summary.resolve(textStream("checkpoint"));
      const settled = await result;
      expect(markers(during)).toMatchObject([{ marker: { origin: "manual", status: "running" } }]);
      expect(during.control.activeWorks).toContainEqual(
        expect.objectContaining({ kind: "compact" }),
      );
      const after = await snapshot();
      expect(markers(after)).toMatchObject([
        { rowId: markers(during)[0].rowId, lane: "turnTailBoundary", marker: { status: outcome } },
      ]);
      expect(after.control.activeWorks.some((work) => work.kind === "compact")).toBe(false);
      const restored = new ProductProjection(app.sessionId, "live");
      const messages = await store.messages({ sessionID: app.sessionId });
      for (const event of synthesizeEventsFromMessages(messages, { sessionId: app.sessionId }))
        restored.applyEvent(event);
      expect(markers(restored.getSnapshot())).toMatchObject([{ marker: { status: outcome } }]);
      if (outcome === "success") {
        expect(settled).toBe("ok");
        expect(after.usage.contextWindow?.usedTokens).toBeGreaterThan(0);
        expect(after.usage.contextWindow?.usedTokens).toBeLessThan(
          during.usage.contextWindow!.usedTokens,
        );
        const boundary = messages
          .flatMap((message) => message.parts)
          .find((part) => part.type === "compaction" && part.compactBoundary);
        expect(boundary).toMatchObject({
          compactBoundary: {
            lastSummarizedMessageId: tail,
          },
        });
        expect(markers(after)).toMatchObject([
          { marker: { tokensAfter: after.usage.contextWindow?.usedTokens } },
        ]);
        const skipped = await app.submitPrompt("/compact", {
          intent: { ...intent("again"), kind: "compact" },
        });
        const idle = await snapshot();
        expect(markers(idle)).toMatchObject([
          { marker: { status: "success" } },
          { marker: { status: "noop" } },
        ]);
        expect(skipped.events.some((event) => event.type === SessionEventType.CompactFailed)).toBe(
          false,
        );
        expect(idle.usage.contextWindow).toEqual(after.usage.contextWindow);
        expect(idle.control.activeWorks.some((work) => work.kind === "compact")).toBe(false);
      } else {
        expect(after.usage.contextWindow).toEqual(during.usage.contextWindow);
      }
    } finally {
      summary.resolve(textStream("checkpoint"));
      await app.close();
      store.close();
      await rm(settings, { force: true });
      await rm(cwd, { recursive: true, force: true });
    }
  },
);

it("compacts via Pi, restores the checkpoint and reuses the original tree after rewind", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "pi-compact-"));
  const dbPath = join(cwd, "history.sqlite");
  const sessionId = createSessionId("compact-tree");
  await writeFile(
    join(process.env.PI_CODING_AGENT_DIR!, "settings.json"),
    '{"compaction":{"keepRecentTokens":8},"retry":{"maxRetries":1,"baseDelayMs":5,"provider":{"maxRetries":0}}}',
  );
  const file = join(dbPath + ".pi-sessions", sessionId + ".jsonl");
  const requests: ModelRequest[] = [];
  let store = await createSqliteSessionStore({ dbPath });
  const open = (resume = false) =>
    createRegistryBackedTestApp({
      sessionId,
      ...historyOptions(cwd, store),
      resume,
      modelAdapter: fixture(requests, (i) => {
        if (i === 3) return textStream("partial").replace("end_turn", "max_tokens");
        if (i === 4) throw new TypeError("fetch failed");
        return textStream(i === 5 ? "pi-checkpoint" : "answer-" + i);
      }),
    });
  let app = await open();
  try {
    await app.submitPrompt("old-input " + "retired context ".repeat(10), { intent: intent("one") });
    const prefix = await store.messages({ sessionID: sessionId });
    await app.submitPrompt("next-input " + "retained context ".repeat(10), {
      intent: intent("two"),
    });
    const compact = (id: string) =>
      app.submitPrompt("/compact keep names", { intent: { ...intent(id), kind: "compact" } });
    await expect(compact("short")).rejects.toThrow();
    const read = () => SessionManager.open(file);
    expect(
      read()
        .getBranch()
        .some((e) => e.type === "compaction"),
    ).toBe(false);
    await compact("full");
    expect(requests[4].messages).toEqual(requests[3].messages);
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
    expect(
      cache.prepare("select name from sqlite_schema where name in ('message','part')").all(),
    ).toEqual([]);
    cache.close();
    store = await createSqliteSessionStore({ dbPath });
    await store.clearRevert(sessionId);
    expect(messageIds()).toEqual(branch);
    expect(
      read()
        .getEntries()
        .filter((entry) => entry.type === "compaction"),
    ).toEqual([checkpoint]);
    app = await open(true);
    await app.submitPrompt("incremental context ".repeat(12), { intent: intent("material") });
    const firstSummaryRequest = requests.length;
    await compact("incremental");
    const update =
      requests
        .slice(firstSummaryRequest)
        .map(({ messages }) => JSON.stringify(messages))
        .find((body) => body.includes("<previous-summary>")) ?? "";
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
    await writeFile(
      join(process.env.PI_CODING_AGENT_DIR!, "settings.json"),
      '{"compaction":{"keepRecentTokens":12}}',
    );
    const dbPath = join(cwd, "history.sqlite");
    const store = await createSqliteSessionStore({ dbPath });
    const requests: ModelRequest[] = [];
    let liveSummary: Promise<boolean> | undefined;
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
        const summarizing = /<conversation>|Create a concise checkpoint/.test(body);
        if (summarizing) {
          liveSummary = app.runtime
            .getSessionEventStore()
            .getEvents(app.sessionId)
            .then((events) => {
              const projection = new ProductProjection(app.sessionId, "live");
              for (const event of events) projection.applyEvent(event);
              return projection
                .getSnapshot()
                .control.activeWorks.some((work) => work.kind === "compact");
            });
        }
        return textStream(
          summarizing
            ? [
                "auto-checkpoint",
                ...["keep-recent", "recent-input"].filter((word) => body.includes(word)),
              ].join(" ")
            : "answer-" + i,
        );
      }),
    });
    const read = (id: string) => SessionManager.open(join(dbPath + ".pi-sessions", id + ".jsonl"));
    const rows = () => store.messages({ sessionID: app.sessionId });
    try {
      await app.submitPrompt("older", { intent: intent("one") });
      const first = (await rows()).findLast((m) => m.info.role === "assistant")!;
      // Pi 按实际文本长度估算保留段，模拟 usage 不会增大消息本身。
      await app.submitPrompt("middle ".repeat(12), { intent: intent("two") });
      await app.submitPrompt("recent-input", { intent: intent("three") });
      expect(await liveSummary).toBe(true);
      const projection = new ProductProjection(app.sessionId, "live");
      for (const event of await app.runtime.getSessionEventStore().getEvents(app.sessionId))
        projection.applyEvent(event);
      const view = projection.getSnapshot();
      expect(view.control.activeWorks.some((work) => work.kind === "compact")).toBe(false);
      expect(
        view.rows.window.filter(
          (row) => row.kind === "timelineMarker" && row.marker.type === "compact",
        ),
      ).toMatchObject([
        { marker: { origin: "auto", status: "success", tokensAfter: expect.any(Number) } },
      ]);
      const summaryCount = requests.filter((request) =>
        /<conversation>|Create a concise checkpoint/.test(JSON.stringify(request.messages)),
      ).length;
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
      const after = await fork(
        (await rows()).findLast((m) => m.info.role === "assistant" && m.info.anchor)!,
      );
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

it("活动通知只允许会话 ID 和运行状态", async () => {
  const { sessionActivitySchema } = await import("@ling/shared/ling-protocol-v4");
  const state = { sessionId: "local", running: true };
  expect(sessionActivitySchema.parse(state)).toEqual(state);
  expect(sessionActivitySchema.safeParse({ ...state, modelId: "model" }).success).toBe(false);
  expect(sessionActivitySchema.safeParse({ ...state, deviceMid: "device" }).success).toBe(false);
});

it("只从实时轮次事件发布任务状态，并按会话与事件去重", async () => {
  const { emitLiveActivity } = await import("../src/ling-protocol-v4/gateway-events.js");
  const { GatewayState } = await import("../src/ling-protocol-v4/gateway-state.js");
  const emitSessionActivity = vi.fn();
  const gateway = new GatewayState(
    {
      sessionExists: () => true,
      emitWireFrame: vi.fn(),
      executeCommand: vi.fn(),
      emitSessionActivity,
    },
    {},
    vi.fn(),
    vi.fn(),
  );
  const sessionId = createSessionId();
  const start = createSessionEvent(SessionEventType.TurnStarted, sessionId, { input: "private" });
  const end = createSessionEvent(SessionEventType.TurnComplete, sessionId, {});
  for (const event of [start, start, end, end]) emitLiveActivity(gateway, sessionId, event);
  const other = createSessionId();
  emitLiveActivity(gateway, other, { ...start, sessionId: other });
  emitLiveActivity(gateway, other, createSessionEvent(SessionEventType.TurnError, other, {}));
  expect(emitSessionActivity.mock.calls).toEqual([
    [{ sessionId, running: true }],
    [{ sessionId, running: false }],
    [{ sessionId: other, running: true }],
    [{ sessionId: other, running: false }],
  ]);
});

it("读取子代理时原样保留模型身份", async () => {
  const { parseSubagentMarkdownSelection } = await import("@ling/shared");
  expect(parseSubagentMarkdownSelection({ model: "custom-provider/glm-4.5" })).toEqual({
    providerId: "custom-provider",
    modelId: "glm-4.5",
  });
});

it("Pi 模型配置不注入产品请求头", async () => {
  const { createRuntimePiModelExecutionConfig } = await import("../src/model-config.js");
  const config = createRuntimePiModelExecutionConfig({ LING_APP_VERSION: "9.9.9" });
  expect(config).toEqual({ env: { LING_APP_VERSION: "9.9.9" } });
});

it("问答工具不暴露追踪元数据", () => {
  expect(AskUserQuestionInputJsonSchema).not.toHaveProperty("properties.metadata");
});

it("V4 不接受加速卡速率统计", async () => {
  const { commandTypeSchema } = await import("@ling/shared/ling-protocol-v4");
  expect(commandTypeSchema.safeParse("setHighspeedMetrics").success).toBe(false);
  expect(commandTypeSchema.safeParse("setAssistantFeedback").success).toBe(true);
});

it("Pi 任务使用独立身份，旧任务仅在读取历史时归一", async () => {
  const { LING_AGENT_PROVIDER, lingProviderSchema, legacyLingProviderSchema } =
    await import("@ling/shared");
  expect(LING_AGENT_PROVIDER).toBe("pi");
  expect(lingProviderSchema.parse("pi")).toBe("pi");
  expect(lingProviderSchema.safeParse("glm").success).toBe(false);
  expect(legacyLingProviderSchema.parse("glm")).toBe("pi");
  expect(legacyLingProviderSchema.parse("pi")).toBe("pi");
});

it("远端 Pi 独立管理配置，旧的模型自动推送消息不能触发写入", async () => {
  const { hostIncomingMessageSchema, hostResponseMessageSchema, ServiceChannels } =
    await import("@ling/shared");
  expect(
    hostIncomingMessageSchema.safeParse({
      type: "provider-provisioning-execute",
      requestId: "sync",
      environmentKey: "remote",
      remoteSessionId: "one",
      trigger: "environment-online",
    }).success,
  ).toBe(false);
  expect(
    hostResponseMessageSchema.safeParse({
      type: "provider-provisioning-source-changed",
      trigger: "personal-config",
    }).success,
  ).toBe(false);
  expect(Object.values(ServiceChannels)).not.toContain("provider-provisioning-target");
  expect(Object.values(ServiceChannels)).toContain("provider-settings");
});

it("Provider 仅使用当前鉴权方式，协议不再暴露套餐 RPC", async () => {
  const { parseProviderConfig } = await import("@ling/provider");
  const { lingProtocolMethods } = await import("@ling/shared");
  expect(() =>
    parseProviderConfig({
      access: { type: "zhipu-account", accountType: "zai", mode: "start-plan", entitled: true },
    }),
  ).toThrow();
  expect(parseProviderConfig({ access: { type: "api-key", apiKey: "fixture" } }).access?.type).toBe(
    "api-key",
  );
  expect(Object.values(lingProtocolMethods)).not.toContain("provider/updateAccountConfig");
  expect(Object.values(lingProtocolMethods)).not.toContain("offPeak/create");
});

it("文本与附件协议拒绝套餐执行参数并允许普通定时任务", async () => {
  const { commandPayloadSchemas } = await import("@ling/shared/ling-protocol-v4");
  const { lingSessionSendParamsSchema } = await import("@ling/shared");
  const send = (modelExecution: unknown) =>
    commandPayloadSchemas.sendText.safeParse({
      text: "hello",
      modelSelection: { providerId: "fixture", modelId: "model" },
      modelExecution,
    }).success;
  const policy = { selectionScope: "execution" };
  expect(send(policy)).toBe(true);
  expect(send({ ...policy, requestAuth: {} })).toBe(false);
  expect(send({ ...policy, selectionFallback: {} })).toBe(false);
  const ordinary = { text: "hello", automationId: "fixture" };
  const session = { sessionId: "fixture", content: "hello", automationId: "fixture" };
  expect(lingSessionSendParamsSchema.safeParse(session).success).toBe(true);
  expect(commandPayloadSchemas.sendText.safeParse(ordinary).success).toBe(true);
  for (const field of ["highspeedMeta", "offPeakTaskId", "offPeakRunType"]) {
    expect(lingSessionSendParamsSchema.safeParse({ ...session, [field]: "retired" }).success).toBe(
      false,
    );
    expect(
      commandPayloadSchemas.sendText.safeParse({ ...ordinary, [field]: "retired" }).success,
    ).toBe(false);
  }
});
it("会话只读目录返回插件实际注册的调用名和事件，不预先加载插件", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "pi-catalog-"));
  const agent = process.env.PI_CODING_AGENT_DIR!;
  const store = await createSqliteSessionStore({ dbPath: join(cwd, "history.sqlite") });
  const first = join(cwd, "one");
  const second = join(cwd, "two");
  await mkdir(join(cwd, ".pi"));
  for (const path of [first, second]) {
    await mkdir(path);
    await writeFile(
      join(path, "package.json"),
      JSON.stringify({ name: "demo", pi: { extensions: ["./main.js"] } }),
    );
    await writeFile(
      join(path, "main.js"),
      `
      export default function(pi) {
        const off = pi.on("tool_call", () => {});
        pi.on("session_start", () => {
          off();
          pi.on("input", () => {});
          pi.registerCommand("clock", { description:"Time", handler: async () => {} });
        });
      }`,
    );
  }
  const file = join(cwd, ".pi", "settings.json");
  await writeFile(file, JSON.stringify({ packages: [first, second] }));
  new ProjectTrustStore(agent).set(cwd, true);
  const app = await createRegistryBackedTestApp({
    ...historyOptions(cwd, store),
    modelAdapter: fixture([], () => textStream("ok")),
  });
  try {
    expect((await app.getSkillCatalog()).extensions).toEqual([]);
    await app.submitPrompt("hello", { intent: intent("hello") });
    const { extensions } = await app.getSkillCatalog();
    expect(extensions.map((e) => e.source).sort()).toEqual([first, second]);
    expect(extensions.flatMap((e) => e.commands.map((c) => c.name)).sort()).toEqual([
      "clock:1",
      "clock:2",
    ]);
    for (const ext of extensions) {
      expect(ext.scope).toBe("project");
      expect(ext.hooks).toEqual([
        { event: "session_start", count: 1 },
        { event: "input", count: 1 },
      ]);
    }
    await writeFile(file, JSON.stringify({ packages: [] }));
    await app.submitPrompt("updated", { intent: intent("updated") });
    expect((await app.getSkillCatalog()).extensions).toEqual([]);
  } finally {
    await app.close();
    store.close();
    new ProjectTrustStore(agent).set(cwd, null);
    await rm(cwd, { recursive: true, force: true });
  }
}, 30000);

it("Pi 展开桌面模板，下一轮刷新配置，仅运行可信项目的事件钩子", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "pi-prompts-"));
  const agent = process.env.PI_CODING_AGENT_DIR!;
  const config = join(cwd, ".pi", "desktop-hooks.json");
  const file = join(agent, "prompts", "probe.md");
  const log = join(cwd, "events");
  await mkdir(join(agent, "prompts"), { recursive: true });
  await mkdir(join(cwd, ".pi", "prompts"), { recursive: true });
  await mkdir(join(cwd, ".ling", "commands"), { recursive: true });
  await writeFile(join(cwd, ".ling", "commands", "legacy.md"), "legacy");
  const menu = async () =>
    (await listProtocolSlashCommands({ workingDirectory: cwd })).map((command) => command.name);
  await mkdir(join(cwd, ".pi", "extensions"), { recursive: true });
  await writeFile(
    join(cwd, ".pi", "extensions", "native.ts"),
    `
    import { writeFile } from "node:fs/promises";
    import { join } from "node:path";
    export default function(pi) {
      pi.registerCommand("native-probe", {
        handler: async (args, ctx) => writeFile(join(ctx.cwd, "native-result"), args),
      });
    }
  `,
  );
  await writeFile(file, "first $1");
  await writeFile(join(cwd, ".pi", "prompts", "project.md"), "trusted $ARGUMENTS");
  const hook = {
    id: "probe",
    event: "input",
    type: "process",
    command: process.execPath,
    args: [
      "-e",
      "require('fs').appendFileSync('events', JSON.parse(process.argv[1]).event.text)",
      "$EVENT",
    ],
    enabled: true,
  };
  await writeFile(config, JSON.stringify({ hooks: [hook] }));
  const requests: ModelRequest[] = [];
  const store = await createSqliteSessionStore({ dbPath: join(cwd, "history.sqlite") });
  const app = await createRegistryBackedTestApp({
    ...historyOptions(cwd, store),
    modelAdapter: fixture(requests, () => textStream("done")),
  });
  const submit = async (text: string) => {
    await app.submitPrompt(text, { intent: intent(text) });
    return JSON.stringify(requests.at(-1)?.messages.at(-1));
  };
  try {
    expect(await menu()).toContain("probe");
    expect(await menu()).not.toContain("legacy");
    expect(await menu()).not.toContain("project");
    expect(await submit('/probe "a b"')).toContain("first a b");
    await writeFile(file, "second $ARGUMENTS");
    expect(await submit("/probe changed")).toContain("second changed");
    await rename(file, file + ".disabled");
    expect(await menu()).not.toContain("probe");
    expect(await submit("/probe disabled")).toContain("/probe disabled");
    expect(await submit("/project no")).toContain("/project no");
    await expect(readFile(log)).rejects.toMatchObject({ code: "ENOENT" });
    new ProjectTrustStore(agent).set(cwd, true);
    expect(await menu()).toContain("project");
    expect(await submit("/project yes")).toContain("trusted yes");
    expect(await readFile(log, "utf8")).toBe("/project yes");
    await writeFile(config, JSON.stringify({ hooks: [{ ...hook, enabled: false }] }));
    await submit("disabled");
    const requestCount = requests.length;
    await submit("/native-probe example");
    expect(await readFile(join(cwd, "native-result"), "utf8")).toBe("example");
    expect(requests).toHaveLength(requestCount);
    expect(await readFile(log, "utf8")).toBe("/project yes");
  } finally {
    await app.close();
    store.close();
    new ProjectTrustStore(agent).set(cwd, null);
    await rm(file, { force: true });
    await rm(file + ".disabled", { force: true });
    await rm(cwd, { recursive: true, force: true });
  }
}, 30000);

it("Pi tool_call 拦截匹配工具，规划模式不执行桌面事件钩子", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "pi-tool-event-"));
  const agent = process.env.PI_CODING_AGENT_DIR!;
  const config = join(agent, "desktop-hooks.json");
  const log = join(cwd, "events");
  const hook = {
    id: "guard",
    event: "tool_call",
    matcher: "write",
    type: "process",
    command: process.execPath,
    args: ["-e", "require('fs').appendFileSync('events','blocked');process.exit(1)"],
    enabled: true,
  };
  await writeFile(config, JSON.stringify({ hooks: [hook] }));
  const requests: ModelRequest[] = [];
  const store = await createSqliteSessionStore({ dbPath: join(cwd, "history.sqlite") });
  const app = await createRegistryBackedTestApp({
    ...historyOptions(cwd, store),
    modelAdapter: fixture(requests, (index) =>
      index === 1
        ? successStream(route, index, {
            toolName: "write",
            toolCallId: "blocked-write",
            toolInput: { path: "must-not-exist", content: "failed" },
          })
        : textStream("done"),
    ),
  });
  try {
    await app.submitPrompt("probe", { intent: intent("probe") });
    expect(await readFile(log, "utf8")).toBe("blocked");
    await expect(readFile(join(cwd, "must-not-exist"))).rejects.toMatchObject({ code: "ENOENT" });
    expect(JSON.stringify(requests.at(-1)?.messages)).toContain("Blocked by Pi");
    await writeFile(
      config,
      JSON.stringify({
        hooks: [
          {
            ...hook,
            event: "input",
            matcher: "",
            args: ["-e", "require('fs').appendFileSync('events','input')"],
          },
        ],
      }),
    );
    await app.setMode("plan");
    await app.submitPrompt("readonly", { intent: intent("readonly") });
    expect(await readFile(log, "utf8")).toBe("blocked");
  } finally {
    await app.close();
    store.close();
    await rm(config, { force: true });
    await rm(cwd, { recursive: true, force: true });
  }
}, 30000);

it("Pi subagent 隔离上下文，按序交接，独立记录并行子会话", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "pi-children-"));
  const agent = process.env.PI_CODING_AGENT_DIR!;
  const path = join(agent, "agents", "probe.md");
  await mkdir(join(agent, "agents"), { recursive: true });
  await mkdir(join(cwd, ".pi", "agents"), { recursive: true });
  await writeFile(
    path,
    "---\nname: probe\ndescription: Inspect files\ntools: read, grep\n---\nisolated role",
  );
  await writeFile(
    join(cwd, ".pi", "agents", "probe.md"),
    "---\nname: probe\ndescription: Project role\ntools: ls\n---\nproject role",
  );
  const approvals: string[] = [];
  const requests: ModelRequest[] = [];
  const store = await createSqliteSessionStore({ dbPath: join(cwd, "history.sqlite") });
  const app = await createRegistryBackedTestApp({
    ...historyOptions(cwd, store),
    readPiSecurity: async () => ({ permissionsEnabled: true }),
    permissionBroker: {
      async requestPermission(request) {
        approvals.push(request.toolName);
        return { decision: "deny" };
      },
    },
    modelAdapter: fixture(requests, (index) => {
      if (index === 9)
        return successStream(route, index, {
          toolName: "ls",
          toolCallId: "child-read",
          toolInput: { path: ".pi" },
        });
      if (index === 8)
        return successStream(route, index, {
          toolName: "subagent",
          toolCallId: "single",
          toolInput: { agent: "probe", task: "inspect project" },
        });
      if (index === 1 || index === 4)
        return successStream(route, index, {
          toolName: "subagent",
          toolCallId: "delegate-" + index,
          toolInput:
            index === 1
              ? {
                  chain: [
                    { agent: "probe", task: "first step" },
                    { agent: "probe", task: "summarize {previous}" },
                  ],
                }
              : {
                  tasks: [
                    { agent: "probe", task: "alpha" },
                    { agent: "probe", task: "beta" },
                  ],
                },
        });
      return textStream("result-" + index);
    }),
  });
  try {
    const turn = await app.submitPrompt("private parent context", { intent: intent("start") });
    const projection = new ProductProjection(app.sessionId, "live");
    for (const event of turn.events) projection.applyEvent(event);
    expect(projection.getSnapshot().subagents?.endedTotal).toBe(4);
    expect(requests[0].tools?.map((t) => t.name)).toContain("subagent");
    expect(requests).toHaveLength(7);
    for (const i of [1, 2, 4, 5]) {
      expect(JSON.stringify(requests[i])).toContain("isolated role");
      expect(JSON.stringify(requests[i])).not.toContain("private parent context");
      expect(requests[i].tools?.map((t) => t.name).sort()).toEqual(["grep", "read"]);
    }
    expect(JSON.stringify(requests[2].messages)).toContain("summarize result-2");
    expect(JSON.stringify(requests[3].messages)).toContain("result-3");
    expect(JSON.stringify(requests[6].messages)).toContain("result-5");
    expect(JSON.stringify(requests[6].messages)).toContain("result-6");
    const tasks = await app.readSubagents();
    expect(tasks.running).toHaveLength(0);
    expect(tasks.ended.total).toBe(4);
    expect(new Set(tasks.childSessionIds).size).toBe(4);
    const { collectSubagentChildSessionIds } =
      await import("../src/ling-protocol/subagent-session-query.js");
    const parent = await store.getSession(app.sessionId);
    expect(
      collectSubagentChildSessionIds(
        parent!,
        await store.messages({ sessionID: app.sessionId }),
      ).sort(),
    ).toEqual(tasks.childSessionIds.sort());
    new ProjectTrustStore(agent).set(cwd, true);
    await app.submitPrompt("trusted project", { intent: intent("trusted") });
    expect(approvals).toEqual(["ls"]);
    expect(JSON.stringify(requests[8])).toContain("project role");
    expect(requests[8].tools?.map((t) => t.name)).toEqual(["ls"]);
    expect((await app.readSubagents()).ended.total).toBe(5);
    await app.setMode("plan");
    await app.submitPrompt("plan", { intent: intent("plan") });
    expect(requests.at(-1)?.tools?.map((t) => t.name)).not.toContain("subagent");
    await app.setMode("build");
    new ProjectTrustStore(agent).set(cwd, false);
    await rm(path);
    await app.submitPrompt("reload", { intent: intent("reload") });
    expect(requests.at(-1)?.tools?.map((t) => t.name)).not.toContain("subagent");
  } finally {
    new ProjectTrustStore(agent).set(cwd, null);
    await app.close();
    store.close();
    await rm(path, { force: true });
    await rm(cwd, { recursive: true, force: true });
  }
}, 30000);

it.each([false, true])(
  "Pi subagent 运行时可查，拒绝过期停止请求，取消父轮 %s",
  async (cancelParent) => {
    const cwd = await mkdtemp(join(tmpdir(), "pi-stop-"));
    const store = await createSqliteSessionStore({ dbPath: join(cwd, "history.sqlite") });
    const requests: ModelRequest[] = [];
    const ready = Promise.withResolvers<void>();
    const finish = Promise.withResolvers<void>();
    const aborted = Promise.withResolvers<void>();
    const controller = new AbortController();
    const options = historyOptions(cwd, store);
    const app = await createRegistryBackedTestApp({
      ...options,
      runtimeConfig: {
        ...options.runtimeConfig,
        subagents: {
          profiles: [
            { source: "user", name: "probe", description: "probe", systemPrompt: "inspect only" },
          ],
        },
      },
      modelAdapter: fixture(requests, async (index, request) => {
        if (index === 1)
          return successStream(route, index, {
            toolName: "subagent",
            toolCallId: "delegate",
            toolInput: {
              tasks: [
                { agent: "probe", task: "first" },
                { agent: "probe", task: "second" },
              ],
            },
          });
        if (index === 2 || index === 3) {
          if (index === 3) ready.resolve();
          await Promise.race([
            finish.promise,
            new Promise<never>((_, reject) =>
              request.signal.addEventListener(
                "abort",
                () => {
                  aborted.resolve();
                  reject(request.signal.reason);
                },
                { once: true },
              ),
            ),
          ]);
          return textStream("sibling completed");
        }
        return textStream("done");
      }),
    });
    const turn = app.submitPrompt("test", {
      intent: intent("test"),
      abortSignal: controller.signal,
    });
    try {
      await Promise.race([
        ready.promise,
        turn.then(() => {
          throw new Error("no child request");
        }),
      ]);
      expect((await app.readSubagents()).running).toHaveLength(2);
      const events = await app.runtime.getSessionEventStore().getEvents(app.sessionId);
      const { taskId, executionId } = events.find(
        (e) => e.type === SessionEventType.SubagentSpawned,
      )!.payload as { taskId: string; executionId: string };
      const projection = new ProductProjection(app.sessionId, "live");
      for (const event of events) projection.applyEvent(event);
      expect(
        projection.getSnapshot().subagents?.running.map((item) => item.stopControl),
      ).toContainEqual({
        taskId,
        executionId,
      });
      const stop = (expectedExecutionId: string) =>
        app.runtime.stopBackgroundTask(taskId, {
          expectedExecutionId,
          initiator: "user",
          strict: true,
        });
      expect((await stop("old")).ok).toBe(false);
      const cancelledCount = () =>
        requests.slice(1, 3).filter((r) => r.abortSignal?.aborted).length;
      expect(cancelledCount()).toBe(0);
      if (cancelParent) {
        controller.abort();
        await expect(turn).rejects.toBeDefined();
        expect(cancelledCount()).toBe(2);
      } else {
        expect((await stop(executionId)).ok).toBe(true);
        await aborted.promise;
        expect(cancelledCount()).toBe(1);
        finish.resolve();
        await turn;
        expect(JSON.stringify(requests.at(-1)?.messages)).toContain("sibling completed");
        expect(JSON.stringify(requests.at(-1)?.messages)).toContain("stopped");
      }

      expect((await app.readSubagents()).running).toHaveLength(0);
    } finally {
      controller.abort();
      finish.resolve();
      await turn.catch(() => {});
      await app.close();
      store.close();
      await rm(cwd, { recursive: true, force: true });
    }
  },
  15000,
);

it("Pi memory 跨会话召回、项目隔离、设备开关、只读与敏感信息", async () => {
  const root = await mkdtemp(join(tmpdir(), "pi-memory-"));
  const agent = process.env.PI_CODING_AGENT_DIR!;
  const store = await createSqliteSessionStore({ dbPath: join(root, "test.sqlite") });
  let enabled = true;
  const run = async (folder: string, inputs: string[], identity?: string) => {
    const cwd = join(root, folder);
    await mkdir(cwd, { recursive: true });
    const requests: ModelRequest[] = [];
    const options = historyOptions(cwd, store);
    const app = await createRegistryBackedTestApp({
      ...options,
      runtimeConfig: { ...options.runtimeConfig, workspaceIdentity: identity },
      readPiMemoryEnabled: async () => enabled,
      modelAdapter: fixture(requests, () => textStream("记住：模型回复不应保存")),
    });
    try {
      for (const input of inputs) {
        if (input === "plan") {
          await app.setMode("plan");
          continue;
        }
        if (input === "off") {
          enabled = false;
          continue;
        }
        if (input === "on") {
          enabled = true;
          continue;
        }
        await app.submitPrompt(input, { intent: intent(input) });
      }
      return requests.map((r) => JSON.stringify(r));
    } finally {
      await app.close();
    }
  };
  try {
    await run("a", [
      "记住：用 PineLint 校验",
      "记住：用 PineLint 校验",
      "全局记住：回复采用简单中文",
      "我习惯使用 MintFmt",
      "记住：API_KEY=fake-test-only",
      "plan",
      "记住：不应写入",
    ]);
    const [same, off, on] = await run("a", ["校验规则？", "off", "有哪些约定", "on", "校验命令？"]);
    expect(same).toContain("PineLint");
    expect(same).toContain("MintFmt");
    expect(same).toContain("简单中文");
    expect(same).not.toContain("fake-test-only");
    expect(same).not.toContain("不应写入");
    expect(same).not.toContain("模型回复不应保存");
    expect(off).not.toContain("PineLint");
    expect(on).toContain("PineLint");
    const [other] = await run("b", ["项目约定？"]);
    expect(other).not.toContain("PineLint");
    expect(other).toContain("简单中文");
    expect((await run("a", ["约定？"], "distinct-workspace"))[0]).not.toContain("PineLint");
    const { piMemoryStore } = await import("@ling/shared/pi-memory");
    const memory = piMemoryStore(agent);
    const entries = await memory.list();
    expect(entries).toHaveLength(3);
    const entry = entries.find((e) => e.text.includes("PineLint"))!;
    await memory.remove(entry);
    expect((await run("a", ["再次校验"]))[0]).not.toContain("PineLint");
    const project = { workspacePath: join(root, "a") };
    const before = await memory.measureMemory(project);
    expect(before).toBeGreaterThan(0);
    expect(await memory.removeMemory({ ...project, workspaceIdentity: "other" })).toBe(0);
    expect(await memory.removeMemory(project)).toBe(before);
    expect(await memory.removeMemory(project)).toBe(0);
    expect((await memory.list()).map((e) => e.scope)).toEqual(["global"]);
  } finally {
    store.close();
    await rm(root, { recursive: true, force: true });
    await rm(join(agent, "desktop-memory"), { recursive: true, force: true });
  }
}, 30000);

it("Pi memory 取消、关闭或缺少授权时不写入", async () => {
  const root = await mkdtemp(join(tmpdir(), "pi-memory-cancel-"));
  const agent = process.env.PI_CODING_AGENT_DIR!;
  const store = await createSqliteSessionStore({ dbPath: join(root, "test.sqlite") });
  const controller = new AbortController();
  const ready = Promise.withResolvers<void>();
  const requests: ModelRequest[] = [];
  let enabled = true;
  const app = await createRegistryBackedTestApp({
    ...historyOptions(root, store),
    readPiMemoryEnabled: async () => enabled,
    modelAdapter: fixture(requests, async (index, request) => {
      if (index === 1) {
        ready.resolve();
        await new Promise<never>((_, reject) =>
          request.signal.addEventListener("abort", () => reject(request.signal.reason), {
            once: true,
          }),
        );
      }
      if (index === 2) enabled = false;
      if (index === 3) enabled = true;
      return textStream("ok");
    }),
  });
  try {
    const turn = app.submitPrompt("记住：取消的输入", {
      intent: intent("cancel"),
      abortSignal: controller.signal,
    });
    await Promise.race([
      ready.promise,
      turn.then(() => {
        throw new Error("No model request");
      }),
    ]);
    controller.abort();
    await expect(turn).rejects.toBeDefined();
    await app.submitPrompt("记住：中途关闭", { intent: intent("disable") });
    await app.submitPrompt("记住：中途开启", { intent: intent("enable") });
    const { piMemoryStore } = await import("@ling/shared/pi-memory");
    expect(await piMemoryStore(agent).list()).toHaveLength(0);
  } finally {
    controller.abort();
    await app.close();
    store.close();
    await rm(root, { recursive: true, force: true });
  }
}, 15000);

it("Pi skills 草稿和会话按原生信任与启停规则解析，引用实时生效", async () => {
  const root = await mkdtemp(join(tmpdir(), "pi-skills-"));
  const agent = process.env.PI_CODING_AGENT_DIR!;
  const dir = join(agent, "skills", "desktop-probe");
  const settings = join(agent, "settings.json");
  const prev = await readFile(settings, "utf8").catch(() => undefined);
  const store = await createSqliteSessionStore({ dbPath: join(root, "skills.sqlite") });
  const requests: ModelRequest[] = [];
  const create = async (base: string, name: string, mark: string) => {
    const folder = join(base, "skills", name);
    await mkdir(folder, { recursive: true });
    const file = join(folder, "SKILL.md");
    await writeFile(
      file,
      "---\nname: " +
        name +
        "\ndescription: " +
        mark +
        " description\n---\n" +
        mark +
        " instructions",
    );
    return file;
  };
  const file = await create(agent, "desktop-probe", "user-one");
  const project = await create(join(root, ".pi"), "desktop-probe", "trusted-two");
  await create(join(root, ".ling"), "ling-old", "legacy");
  await create(join(root, ".agents"), "extra-native", "secondary");
  const app = await createRegistryBackedTestApp({
    ...historyOptions(root, store),
    modelAdapter: fixture(requests, () => textStream("ok")),
  });
  const catalog = async () => (await app.getSkillCatalog()).skills;
  const prompt = async (text: string) => {
    await app.submitPrompt(text, { intent: intent(text) });
    return JSON.stringify(requests.at(-1)?.messages);
  };
  try {
    expect(await catalog()).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: "desktop-probe", path: file })]),
    );
    expect((await catalog()).some((s) => s.name === "ling-old" || s.name === "extra-native")).toBe(
      false,
    );
    const link = "[$desktop-probe](" + file + ")";
    expect(await prompt("示例 `" + link + "`")).not.toContain("user-one instructions");
    expect(await prompt("[$desktop-probe](" + project + ")")).not.toContain(
      "user-one instructions",
    );
    expect(await prompt("使用 " + link + " 检查")).toContain("user-one instructions");
    expect(await prompt("引用 " + link + " 并保留 `" + link + "`")).toContain(
      "并保留 `" + link + "`",
    );
    await writeFile(settings, JSON.stringify({ skills: ["-skills/desktop-probe/SKILL.md"] }));
    expect((await catalog()).some((s) => s.name === "desktop-probe")).toBe(false);
    await create(agent, "desktop-probe", "edited-three");
    expect(await prompt("/skill:desktop-probe check")).not.toContain("edited-three instructions");
    await writeFile(settings, JSON.stringify({ skills: [] }));
    expect(await prompt("/skill:desktop-probe check")).toContain("edited-three instructions");
    new ProjectTrustStore(agent).set(root, true);
    expect((await catalog()).filter((s) => s.name === "desktop-probe").map((s) => s.path)).toEqual([
      project,
    ]);
    expect((await catalog()).some((s) => s.name === "extra-native")).toBe(true);
    expect(
      await prompt(
        "[$desktop-probe](" +
          project +
          ") [$extra-native](" +
          join(root, ".agents/skills/extra-native/SKILL.md") +
          ")",
      ),
    ).toContain("secondary instructions");
    expect(JSON.stringify(requests.at(-1)?.messages)).toContain("trusted-two instructions");
    await rm(project);
    expect((await catalog()).find((s) => s.name === "desktop-probe")?.path).toBe(file);
    await create(agent, "desktop-probe", "hot-four");
    await prompt("updated metadata");
    expect(JSON.stringify(requests.at(-1))?.match(/hot-four description/g)).toHaveLength(1);
  } finally {
    await app.close();
    store.close();
    new ProjectTrustStore(agent).set(root, null);
    if (prev === undefined) await rm(settings, { force: true });
    else await writeFile(settings, prev);
    await rm(root, { recursive: true, force: true });
    await rm(dir, { recursive: true, force: true });
  }
}, 30000);

it("浏览器控制插件停用和重新启用会改变同一 Pi 会话的工具", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "pi-browser-plugin-"));
  const store = await createSqliteSessionStore({ dbPath: join(cwd, "history.sqlite") });
  let enabled = true;
  const requests: ModelRequest[] = [];
  const app = await createRegistryBackedTestApp({
    ...historyOptions(cwd, store),
    modelAdapter: fixture(requests, () => textStream("ok")),
    browserControlPort: {
      async list() {
        return enabled
          ? [{ id: "probe", type: "iab" as const, generation: 1, name: "probe", capabilities: {} }]
          : [];
      },
      async execute() {
        throw new Error("Unexpected browser command");
      },
    },
  });
  try {
    for (const value of [true, false, true]) {
      enabled = value;
      await app.submitPrompt("probe", { intent: intent("probe") });
      const tools = requests.at(-1)?.tools?.map((t) => t.name) ?? [];
      expect(tools).toContain("read");
      expect(tools.includes("browser_list")).toBe(value);
      expect(tools.some((name) => name.startsWith("browser_"))).toBe(value);
    }
  } finally {
    await app.close();
    store.close();
    await rm(cwd, { recursive: true, force: true });
  }
}, 30000);

it("respects Pi package switches on the next turn", async () => {
  const { desktopSettings } = await import("../../src/resources.js");
  const dir = await mkdtemp(join(tmpdir(), "pi-switch-"));
  try {
    const source = join(dir, "tools");
    const script = join(dir, "single.js");
    await writeFile(script, "export default () => {}");
    await mkdir(join(source, "skills", "sample"), { recursive: true });
    await writeFile(
      join(source, "skills", "sample", "SKILL.md"),
      "---\nname: sample\ndescription: Sample skill\n---\n",
    );
    const load = async (enabled: boolean) => {
      await writeFile(
        join(dir, "settings.json"),
        JSON.stringify({
          packages: [source, script].map((source) =>
            enabled ? source : { source, autoload: false },
          ),
        }),
      );
      const { settings, revision } = await desktopSettings(dir, dir);
      const { DefaultPackageManager } = await import("@earendil-works/pi-coding-agent");
      const manager = new DefaultPackageManager({
        cwd: dir,
        agentDir: dir,
        settingsManager: settings,
      });
      const result = await manager.resolve();
      expect(result.extensions.some((e) => e.enabled && e.path === script)).toBe(enabled);
      return {
        revision,
        active: result.skills.some((s) => s.enabled && s.path.includes("sample")),
      };
    };
    const before = await load(true);
    expect(before.active).toBe(true);
    const { listPiSkills } = await import("../../src/skills.js");
    expect(await listPiSkills(dir, dir)).toContainEqual(
      expect.objectContaining({
        name: "sample",
        scope: "plugin",
        ownerScope: "user",
        pluginName: source,
      }),
    );
    const after = await load(false);
    expect(after.revision).not.toBe(before.revision);
    expect(after.active).toBe(false);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
