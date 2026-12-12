import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SessionManager } from "@earendil-works/pi-coding-agent";
import { createSqliteSessionStore } from "@ling/adapters/storage";
import { createSessionId, type ModelNetworkStatusEvent, type ModelRequest } from "@ling/contracts";
import { expect, it } from "vitest";
import { createRegistryBackedTestApp } from "../helpers/registry-backed-test-app.js";
import { fixture, intent, textStream } from "./pi-fixture.js";

it("lets Pi stream and continue past text responses until its final settlement", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "pi-loop-"));
  const agentDir = join(cwd, "agent");
  const dbPath = join(cwd, "history.sqlite");
  await mkdir(join(agentDir, "extensions"), { recursive: true });
  await writeFile(
    join(agentDir, "extensions", "loop.ts"),
    `
    import {appendFile} from "node:fs/promises";
    export default function(pi){
      let turns=0;
      const mark=(ctx,value)=>appendFile(ctx.cwd+"/events",value+"\\n");
      const again=content=>({continue:true,entries:[{type:"custom_message",customType:"follow-up",display:false,content}]});
      pi.on("context",(_,ctx)=>mark(ctx,"context"));
      pi.on("before_provider_request",async(e,ctx)=>{
        await mark(ctx,"request");
        return {...e.payload,temperature:0.25};
      });
      pi.on("after_provider_response",(e,ctx)=>mark(ctx,"response-"+e.status));
      pi.on("message_update",async(e,ctx)=>{
        if(e.assistantMessageEvent.type==="text_delta") await mark(ctx,e.assistantMessageEvent.delta);
      });
      pi.on("turn_end",async(e,ctx)=>{
        await mark(ctx,"end");
        if(++turns===1) {
          pi.sendUserMessage("pi-queued-input",{deliverAs:"followUp"});
          return again("pi-turn-follow-up");
        }
      });
      pi.on("agent_before_settle",()=>turns===2?again("pi-settle-follow-up"):undefined);
      pi.on("agent_settled",(_,ctx)=>mark(ctx,"settled"));
    }`,
  );
  const requests: ModelRequest[] = [];
  const sessionId = createSessionId("loop");
  const store = await createSqliteSessionStore({ dbPath });
  const app = await createRegistryBackedTestApp({
    sessionId,
    sessionStore: store,
    env: { LING_STORAGE_DIR: cwd, PI_CODING_AGENT_DIR: agentDir },
    skipUserConfig: true,
    runtimeConfig: { workingDirectory: cwd, memory: { extractionEnabled: false } },
    configuredDefaultModelSelection: { providerId: "zai", modelId: "glm-4.6" },
    modelAdapter: fixture(requests, (i) => {
      if (i > 3) throw new Error("extra model call");
      return textStream("answer-" + i);
    }),
  });
  try {
    const result = await app.submitPrompt("loop", { intent: intent("loop") });
    expect(requests).toHaveLength(3);
    for (const request of requests) expect(request).toMatchObject({ temperature: 0.25 });
    expect(JSON.stringify(requests[1].messages).match(/pi-turn-follow-up/g)).toHaveLength(1);
    const final = JSON.stringify(requests[2].messages);
    for (const text of ["answer-1", "answer-2", "pi-turn-follow-up", "pi-settle-follow-up"])
      expect(final.split(text)).toHaveLength(2);
    expect(final.split("pi-queued-input")).toHaveLength(2);
    expect(result.response).toBe("answer-3");
    expect((await readFile(join(cwd, "events"), "utf8")).trim().split("\n")).toEqual([
      "context",
      "request",
      "response-200",
      "answer-1",
      "end",
      "context",
      "request",
      "response-200",
      "answer-2",
      "end",
      "context",
      "request",
      "response-200",
      "answer-3",
      "end",
      "settled",
    ]);
    const rows = (await store.messages({ sessionID: sessionId })).filter(
      (m) => m.info.role === "assistant",
    );
    expect(rows).toHaveLength(3);
    expect(rows.filter((m) => m.info.anchor?.boundaryMessageId)).toHaveLength(1);
    expect(rows.at(-1)?.info.anchor).toMatchObject({
      boundaryMessageId: rows.at(-1)?.info.id,
      historyRoundCount: 3,
      orderedMessageIds: expect.arrayContaining(rows.map((m) => m.info.id)),
    });
    const messages = SessionManager.open(
      join(dbPath + ".pi-sessions", sessionId + ".jsonl"),
    ).buildSessionContext().messages;
    expect(messages.filter((m) => m.role === "assistant")).toHaveLength(3);
    expect(messages.filter((m) => m.role === "custom")).toHaveLength(3);
    expect(JSON.stringify(messages).split("pi-queued-input")).toHaveLength(2);
    expect(rows.filter((row) => JSON.stringify(row).includes("pi-queued-input"))).toHaveLength(0);
  } finally {
    await app.close();
    store.close();
    await rm(cwd, { recursive: true, force: true });
  }
}, 30000);

it("asks Pi to continue truncated text once and commits the final response", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "pi-length-"));
  const requests: ModelRequest[] = [];
  const store = await createSqliteSessionStore({ dbPath: join(cwd, "history.sqlite") });
  const app = await createRegistryBackedTestApp({
    sessionStore: store,
    env: { LING_STORAGE_DIR: cwd, PI_CODING_AGENT_DIR: join(cwd, "agent") },
    skipUserConfig: true,
    runtimeConfig: { workingDirectory: cwd, memory: { extractionEnabled: false } },
    configuredDefaultModelSelection: { providerId: "zai", modelId: "glm-4.6" },
    modelAdapter: fixture(requests, (i) =>
      i === 1 ? textStream("partial").replace("end_turn", "max_tokens") : textStream("finished"),
    ),
  });
  try {
    const reply = await app.submitPrompt("length", { intent: intent("length") });
    expect(requests).toHaveLength(2);
    const next = JSON.stringify(requests[1].messages);
    expect(next.match(/partial/g)).toHaveLength(1);
    expect(next.match(/Output token limit hit/g)).toHaveLength(1);
    expect(reply.response).toBe("finished");
  } finally {
    await app.close();
    store.close();
    await rm(cwd, { recursive: true, force: true });
  }
}, 30000);

it.each(["before", "after"])(
  "handles a Pi transport failure %s visible output without replaying the turn",
  async (when) => {
    const cwd = await mkdtemp(join(tmpdir(), "pi-retry-"));
    const requests: ModelRequest[] = [];
    const store = await createSqliteSessionStore({ dbPath: join(cwd, "history.sqlite") });
    const events: ModelNetworkStatusEvent[] = [];
    const visible = Promise.withResolvers<void>();
    const modelAdapter = fixture(
      requests,
      (i) => {
        if (i > 1) return textStream("recovered");
        if (when === "before") return new Response("unavailable", { status: 503 });
        const encoder = new TextEncoder();
        return new Response(
          new ReadableStream({
            async start(controller) {
              controller.enqueue(
                encoder.encode(textStream("partial").split("event: message_delta")[0]),
              );
              await visible.promise;
              controller.error(new TypeError("connection reset"));
            },
          }),
          { headers: { "content-type": "text/event-stream" } },
        );
      },
      2,
    );
    modelAdapter.addStatusSink({
      publish(event) {
        events.push(event);
      },
    });
    const app = await createRegistryBackedTestApp({
      sessionStore: store,
      env: { LING_STORAGE_DIR: cwd, PI_CODING_AGENT_DIR: join(cwd, "agent") },
      skipUserConfig: true,
      runtimeConfig: { workingDirectory: cwd, memory: { extractionEnabled: false } },
      configuredDefaultModelSelection: { providerId: "zai", modelId: "glm-4.6" },
      modelAdapter,
    });
    try {
      const reply = app.submitPrompt("retry", {
        intent: intent("retry"),
        onEvent(event) {
          if (
            event.type === "model_streaming" &&
            "delta" in event.payload &&
            event.payload.delta === "partial"
          )
            visible.resolve();
        },
      });
      if (when === "after") {
        await expect(reply).rejects.toThrow();
        expect(requests).toHaveLength(1);
        expect(events.map((e) => e.type)).toEqual([
          "model_request_started",
          "model_request_failed",
        ]);
        expect(events[1]).toMatchObject({ streamOutputCommitted: true });
        return;
      }
      expect((await reply).response).toBe("recovered");
      expect(requests).toHaveLength(2);
      expect(requests[1].messages).toEqual(requests[0].messages);
      expect(events.map((e) => e.type)).toEqual([
        "model_request_started",
        "model_request_completed",
      ]);
      // 普通请求的传输重试归 Pi provider。两次 HTTP 请求共用一次准入，历史只提交一轮。
      expect(events[0].requestId).toBe(events[1].requestId);
      expect(events[1]).toMatchObject({ attempt: 1, usage: { outputTokens: 2 } });
      const pi = SessionManager.open(
        join(cwd, "history.sqlite.pi-sessions", app.sessionId + ".jsonl"),
      );
      expect(pi.buildSessionContext().messages.map((message) => message.role)).toEqual([
        "user",
        "assistant",
      ]);
    } finally {
      await app.close();
      store.close();
      await rm(cwd, { recursive: true, force: true });
    }
  },
  30000,
);
