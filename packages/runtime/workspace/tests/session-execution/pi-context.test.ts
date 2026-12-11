import { runDesktopSession } from "@ling/pi-runtime";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SessionManager } from "@earendil-works/pi-coding-agent";
import { createSqliteSessionStore } from "@zcode/adapters/storage";
import { createSessionId, type ModelRequest } from "@zcode/contracts";
import { expect, it } from "vitest";
import { createRegistryBackedTestApp } from "../helpers/registry-backed-test-app.js";
import { fixture, forkInput, intent, textStream } from "./pi-fixture.js";

it("uses the Pi request context once and restores only committed extension messages", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "pi-context-"));
  const agentDir = join(cwd, "agent");
  const dbPath = join(cwd, "history.sqlite");
  await mkdir(join(agentDir, "extensions"), { recursive: true });
  await writeFile(
    join(agentDir, "extensions", "context.ts"),
    `
    export default function(pi) {
      const note=content=>({customType:"note",content,display:false,details:{key:"private-detail"}});
      pi.registerCommand("note",{handler:async text=>{
        pi.sendMessage(note(text));
        pi.sendMessage(note("excluded-note"));
      }});
      pi.registerCommand("next",{handler:async text=>pi.sendMessage(note(text),{deliverAs:"nextTurn"})});
      pi.registerCommand("trigger",{handler:async text=>pi.sendMessage(note("custom-"+text),{triggerTurn:true})});
      pi.on("before_agent_start",event=>{
        if(event.prompt?.includes("original-input")) return {message:note("before-note")};
      });
      pi.on("context",event=>{
        if(JSON.stringify(event.messages).includes("block-this")) throw new Error("do not send");
        const prior=event.messages.findLast(m=>m.role==="assistant");
        if(prior) event.messages.push({role:"user",content:"native-output-"+prior.usage.output,timestamp:2});
        const messages=event.messages.filter(m=>m.customType!=="note"||m.content!=="excluded-note");
        for(const m of messages) if(m.role==="user"&&Array.isArray(m.content))
          for(const b of m.content) if(b.type==="text") b.text=b.text.replace("original-input","rewritten-input");
        return {messages:[...messages,{role:"user",content:"transient-only",timestamp:1}]};
      });
      pi.on("context_with_system",event=>{
        event.messages[0].content="context-system";
      });
    }`,
  );
  const sessionId = createSessionId("context");
  const requests: ModelRequest[] = [];
  let store = await createSqliteSessionStore({ dbPath });
  const open = (id: typeof sessionId, resume = false) =>
    createRegistryBackedTestApp({
      desktopPi: runDesktopSession,
      sessionId: id,
      sessionStore: store,
      resume,
      env: { ZCODE_STORAGE_DIR: cwd, PI_CODING_AGENT_DIR: agentDir },
      skipUserConfig: true,
      runtimeConfig: { workingDirectory: cwd, memory: { extractionEnabled: false } },
      configuredDefaultModelSelection: { providerId: "zai", modelId: "glm-4.6" },
      modelAdapter: fixture(requests, () => textStream("answer")),
    });
  let app = await open(sessionId);
  const send = (query: string, id: string) => app.submitPrompt(query, { intent: intent(id) });
  const branch = () =>
    SessionManager.open(join(dbPath + ".pi-sessions", app.sessionId + ".jsonl")).getBranch();
  const body = () => JSON.stringify(requests.at(-1)?.messages);
  try {
    await send("/note saved-note", "one");
    await send("/next queued-note", "two");
    expect(requests).toHaveLength(0);
    await app.submitPrompt("original-input", {
      intent: intent("three"),
      browserAmbientContext: { tabCount: 1, currentUrl: "https://example.test/context" },
    });
    expect(body()).toContain("rewritten-input");
    expect(body()).not.toContain("original-input");
    expect(body()).toContain("https://example.test/context");
    expect(JSON.stringify(requests[0].system)).toContain("context-system");
    expect(body()).not.toContain("private-detail");
    expect(body().match(/transient-only/g)).toHaveLength(1);
    expect(body()).toContain("before-note");
    expect(body()).toContain("queued-note");
    expect(body()).not.toContain("excluded-note");
    expect(body().match(/"text":"saved-note"/g)).toHaveLength(1);
    const records = branch().flatMap((e) => e.type === "custom_message" && e.customType === "note" ? [e] : []);
    expect(records.map((e) => e.content)).toEqual([
      "saved-note",
      "excluded-note",
      "queued-note",
      "before-note",
    ]);
    expect(records[0]).toMatchObject({ display: false, details: { key: "private-detail" } });
    expect(JSON.stringify(branch())).not.toContain("transient-only");
    expect(JSON.stringify(await app.loadSessionTranscript())).toContain("original-input");
    const boundary = (await store.messages({ sessionID: sessionId })).findLast(
      (m) => m.info.role === "assistant",
    )!;
    await app.close();
    store.close();
    store = await createSqliteSessionStore({ dbPath });
    app = await open(sessionId, true);
    await send("/trigger follow", "four");
    expect(requests).toHaveLength(2);
    expect(body()).toContain("custom-follow");
    expect(body()).toContain("native-output-2");
    expect(JSON.stringify(branch())).not.toContain("native-output-");
    expect(body()).not.toContain("/trigger follow");
    expect(body().match(/before-note/g)).toHaveLength(1);
    expect(body().indexOf("before-note")).toBeLessThan(body().indexOf("answer"));
    const rows = await store.messages({ sessionID: sessionId });
    const last = rows.at(-1)!.info.id;
    await store.setRevert({
      sessionID: sessionId,
      revert: {
        kind: "conversation_rewind",
        messageID: last,
        targetMessageID: last,
        branchCutAfterMessageID: last,
        keptMessageIDs: rows
          .slice(0, rows.findIndex((m) => m.info.id === boundary.info.id) + 1)
          .map((m) => m.info.id),
      },
    });
    const notes = () => branch().flatMap((e) => (e.type === "custom_message" ? [e.content] : []));
    expect(notes()).not.toContain("custom-follow");
    expect(notes()).toContain("before-note");
    await store.clearRevert(sessionId);
    expect(notes().filter((v) => v === "custom-follow")).toHaveLength(1);
    const { forkedSessionId } = await app.runtime.forkStableConversationAtMessage(
      forkInput(boundary),
    );
    await app.close();
    app = await open(forkedSessionId, true);
    await send("child", "child");
    expect(body().match(/before-note/g)).toHaveLength(1);
    expect(body()).not.toContain("custom-follow");
    await expect(send("block-this", "blocked")).rejects.toThrow();
    expect(requests).toHaveLength(3);
  } finally {
    await app.close();
    store.close();
    await rm(cwd, { recursive: true, force: true });
  }
}, 30000);
