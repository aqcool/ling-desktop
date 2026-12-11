import { runDesktopSession } from "@ling/pi-runtime";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SessionManager } from "@earendil-works/pi-coding-agent";
import { createSqliteSessionStore } from "@zcode/adapters/storage";
import { createSessionId, type ModelRequest } from "@zcode/contracts";
import { expect, it } from "vitest";
import { createRegistryBackedTestApp } from "../helpers/registry-backed-test-app.js";
import { fixture, forkInput, intent, textStream } from "./pi-fixture.js";

it("restores native command state only along the selected branch and waits for extension prompts", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "pi-commands-"));
  const dbPath = join(cwd, "history.sqlite");
  const agentDir = join(cwd, "agent");
  await mkdir(join(agentDir, "extensions"), { recursive: true });
  await writeFile(
    join(agentDir, "extensions", "commands.ts"),
    `
    import { writeFile } from "node:fs/promises";
    export default function(pi) {
      pi.registerCommand("remember",{handler:async args=>pi.appendEntry("demo", {value:args})});
      pi.registerCommand("ask",{handler:async args=>pi.sendUserMessage("expanded "+args)});
      pi.registerCommand("inspect",{handler:async (_,ctx)=>{
        const values=ctx.sessionManager.getBranch().filter(e=>e.customType==="demo").map(e=>e.data.value);
        await writeFile(ctx.cwd+"/seen",JSON.stringify(values));
      }});
      pi.registerCommand("broken",{handler:async ()=>{
        pi.appendEntry("demo",{value:"discard"});
        throw new Error("private failure");
      }});
      pi.registerCommand("forge",{handler:async ()=>pi.appendEntry("zcode.message.v1",{})});
      pi.on("session_shutdown",()=>pi.appendEntry("closed","extension-private-state"));
    }`,
  );
  const sessionId = createSessionId("commands");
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
      runtimeConfig: { workingDirectory: cwd },
      configuredDefaultModelSelection: { providerId: "zai", modelId: "glm-4.6" },
      modelAdapter: fixture(requests, () => textStream("ok")),
    });
  let app = await open(sessionId);
  const send = (query: string, id: string) => app.submitPrompt(query, { intent: intent(id) });
  const branch = () =>
    SessionManager.open(join(dbPath + ".pi-sessions", sessionId + ".jsonl")).getBranch();
  const values = () =>
    branch().flatMap((e) => (e.type === "custom" && e.customType === "demo" ? [e.data] : []));
  try {
    await send("/remember first value", "one");
    expect(requests).toHaveLength(0);
    expect(values()).toEqual([{ value: "first value" }]);
    expect(branch().filter((e) => e.type === "custom" && e.customType === "closed")).toHaveLength(
      1,
    );
    await app.close();
    store.close();
    store = await createSqliteSessionStore({ dbPath });
    app = await open(sessionId, true);
    await send("/inspect", "inspect");
    expect(await readFile(join(cwd, "seen"), "utf8")).toBe('["first value"]');
    await app.submitPrompt("/ask hello", {
      intent: intent("ask"),
      modelExecution: { memoryExtraction: "skip", selectionScope: "execution" },
    });
    expect(requests).toHaveLength(1);
    expect(JSON.stringify(requests[0].messages)).toContain("expanded hello");
    expect(JSON.stringify(requests[0])).not.toContain("extension-private-state");
    expect(JSON.stringify(await app.loadSessionTranscript())).not.toContain(
      "extension-private-state",
    );
    const prefix = await store.messages({ sessionID: sessionId });
    const boundary = prefix.findLast((m) => m.info.role === "assistant")!;
    await send("/remember later", "two");
    const last = (await store.messages({ sessionID: sessionId })).at(-1)!.info.id;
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
    expect(values()).toEqual([{ value: "first value" }]);
    await store.clearRevert(sessionId);
    expect(values()).toEqual([{ value: "first value" }, { value: "later" }]);
    await expect(send("/broken", "broken")).rejects.toMatchObject({
      cause: { message: "Pi extension error: command" },
    });
    await expect(send("/forge", "forge")).rejects.toThrow();
    expect(values()).toHaveLength(2);
    const { forkedSessionId } = await app.runtime.forkStableConversationAtMessage(
      forkInput(boundary),
    );
    await app.close();
    app = await open(forkedSessionId, true);
    await send("/inspect", "child");
    expect(await readFile(join(cwd, "seen"), "utf8")).toBe('["first value"]');
    expect(requests).toHaveLength(1);
  } finally {
    await app.close();
    store.close();
    await rm(cwd, { recursive: true, force: true });
  }
}, 30000);
