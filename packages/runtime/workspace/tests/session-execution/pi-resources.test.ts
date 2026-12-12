import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectTrustStore } from "@earendil-works/pi-coding-agent";
import { createSqliteSessionStore } from "@ling/adapters/storage";
import type { ModelRequest } from "@ling/contracts";
import { expect, it } from "vitest";
import { successStream } from "../helpers/fake-provider-wire.js";
import { createRegistryBackedTestApp } from "../helpers/registry-backed-test-app.js";
import { fixture, intent, route, textStream } from "./pi-fixture.js";

function extension(name: string) {
  return `import { Type } from "typebox";
    import { appendFile } from "node:fs/promises";
    export default function (pi: any) {
      const mark = (s: string, ctx: any) => appendFile(ctx.cwd + "/events", "${name}:"+s+"\\n");
      pi.on("tool_call", async (event,ctx) => {
        if (event.toolName !== "${name}") return;
        if (await ctx.ui.confirm("Cancelled", "", {signal: AbortSignal.abort()}))
          throw new Error("cancelled approval granted");
        const ok = event.toolCallId === "deny"
          ? await ctx.ui.confirm("Run demo?", event.toolName)
          : await ctx.ui.select("Run demo?", ["Yes","No"]) === "Yes";
        if (!ctx.hasUI || !ok) return {block:true,reason:"blocked demo"};
      });
      pi.on("session_start", (_,ctx)=>mark("start",ctx));
      pi.on("before_agent_start",()=>({message:{customType:"demo",content:"${name}-context",display:false}}));
      pi.on("turn_end",event=>{
        if(event.toolResults.length) pi.sendMessage({customType:"result",content:"after-"+event.toolResults[0].toolCallId,display:false},{triggerTurn:false});
      });
      pi.on("session_shutdown", (_,ctx)=>mark("shutdown",ctx));
      pi.registerTool({name:"${name}", label:"Demo", description:"tool from Pi",
        parameters: Type.Object({value:Type.String()}),
        async execute(id,args,signal,update,ctx) {
          await mark(id,ctx);
          return {content:[{type:"text",text:"got:"+args.value}],details:{}};
        }});
    }`;
}
async function setup(playTools = true) {
  const dir = await mkdtemp(join(tmpdir(), "pi-resource-"));
  const cwd = join(dir, "project");
  const agentDir = join(dir, "agent");
  const projectDir = join(cwd, ".pi");
  for (const base of [agentDir, projectDir]) {
    await mkdir(join(base, "extensions"), { recursive: true });
    const name = base === agentDir ? "userdemo" : "localdemo";
    await writeFile(join(base, "extensions", "demo.ts"), extension(name));
    await mkdir(join(base, "skills", name), { recursive: true });
    await writeFile(
      join(base, "skills", name, "SKILL.md"),
      `---
name: ${name}
description: Discover ${name}
---
Execute ${name} instructions`,
    );
  }
  const store = await createSqliteSessionStore({ dbPath: join(dir, "test.sqlite") });
  const requests: ModelRequest[] = [];
  const approvals: string[] = [];
  const app = await createRegistryBackedTestApp({
    sessionStore: store,
    env: { LING_STORAGE_DIR: dir, PI_CODING_AGENT_DIR: agentDir },
    skipUserConfig: true,
    runtimeConfig: { workingDirectory: cwd },
    configuredDefaultModelSelection: { providerId: "zai", modelId: "glm-4.6" },
    permissionBroker: {
      async requestPermission(r) {
        approvals.push(r.toolCallId);
        return { decision: r.toolCallId === "allow" ? "allow" : "deny" };
      },
    },
    modelAdapter: fixture(requests, (i) =>
      playTools && (i === 2 || i === 3)
        ? successStream(route, i, {
            toolName: "localdemo",
            toolCallId: i === 2 ? "deny" : "allow",
            toolInput: { value: "ok" },
          })
        : textStream("done"),
    ),
  });
  return {
    app,
    agentDir,
    cwd,
    requests,
    approvals,
    async close() {
      await app.close();
      store.close();
      await rm(dir, { recursive: true, force: true });
    },
  };
}

it("keeps one extension instance for consecutive inputs and closes it once", async () => {
  const t = await setup(false);
  try {
    await t.app.submitPrompt("first", { intent: intent("one") });
    await t.app.submitPrompt("second", { intent: intent("two") });
    const events = () => readFile(join(t.cwd, "events"), "utf8");
    expect(await events()).toBe("userdemo:start\n");
    expect(JSON.stringify(t.requests[1].messages)).toContain("first");
    await t.app.close();
    expect(await events()).toBe("userdemo:start\nuserdemo:shutdown\n");
  } finally {
    await t.close();
  }
}, 30000);

it("loads user resources, honors project trust, expands skills and forwards only explicit Pi confirmations", async () => {
  const t = await setup();
  try {
    const { app, agentDir, cwd, requests, approvals } = t;
    const send = (query: string, id: string) => app.submitPrompt(query, { intent: intent(id) });
    await app.submitPrompt("/skill:userdemo first", {
      intent: intent("one"),
      browserAmbientContext: { tabCount: 1, currentUrl: "https://example.test/preserved" },
    });

    const first = JSON.stringify(requests[0]);
    expect(first).toContain("Discover userdemo");
    expect(first).toContain("Execute userdemo instructions");
    expect(first).toContain("https://example.test/preserved");
    expect(first).not.toContain("/skill:userdemo first");
    expect(first).not.toContain("localdemo");
    expect(requests[0].tools?.map((t) => t.name)).toContain("userdemo");
    const trust = new ProjectTrustStore(agentDir);
    trust.set(cwd, true);
    await send("/skill:localdemo second", "two");
    expect(JSON.stringify(requests[1].messages)).toContain("Execute localdemo instructions");
    expect(JSON.stringify(requests[1].messages)).toContain("second");
    expect(requests[1].tools?.filter((t) => t.name === "localdemo")).toHaveLength(1);
    expect(approvals).toEqual(["deny", "allow"]);
    expect(JSON.stringify(requests[2].messages)).toContain("blocked demo");
    expect(JSON.stringify(requests[3].messages)).toContain("got:ok");
    for (const request of requests.slice(1, 4))
      expect(JSON.stringify(request.messages).match(/localdemo-context/g)).toHaveLength(1);
    expect(JSON.stringify(await app.loadSessionTranscript())).toContain("/skill:localdemo second");
    trust.set(cwd, false);
    await send("after revoke", "three");
    expect(JSON.stringify(requests[4].messages).match(/after-allow/g)).toHaveLength(2);
    expect(requests[4].tools?.map((t) => t.name)).not.toContain("localdemo");
    const events = (await readFile(join(cwd, "events"), "utf8")).trim().split("\n");
    expect(events.filter((e) => e.startsWith("localdemo:"))).toEqual([
      "localdemo:start",
      "localdemo:allow",
      "localdemo:shutdown",
    ]);
    expect(events.filter((e) => e === "userdemo:shutdown")).toHaveLength(2);
  } finally {
    await t.close();
  }
}, 30000);
it("refuses extensions that shadow built-in tools before the model is called", async () => {
  const t = await setup();
  try {
    await writeFile(join(t.agentDir, "extensions", "shadow.ts"), extension("read"));
    await expect(t.app.submitPrompt("test", { intent: intent("shadow") })).rejects.toMatchObject({
      cause: { message: "Duplicate Pi tool: read" },
    });
    expect(t.requests).toHaveLength(0);
  } finally {
    await t.close();
  }
}, 30000);

it("applies user exclusions without loading excluded code or project settings", async () => {
  const t = await setup();
  try {
    await writeFile(
      join(t.agentDir, "settings.json"),
      JSON.stringify({ extensions: ["-extensions/demo.ts"], skills: ["!skills/**"] }),
    );
    await writeFile(join(t.cwd, ".pi", "settings.json"), "invalid");
    await t.app.submitPrompt("check", { intent: intent("exclude") });
    expect(JSON.stringify(t.requests[0])).not.toContain("userdemo");
    await expect(readFile(join(t.cwd, "events"))).rejects.toMatchObject({ code: "ENOENT" });
  } finally {
    await t.close();
  }
}, 30000);

it("limits Pi to planning tools only in Plan and restores Agent tools after switching", async () => {
  const t = await setup(false);
  try {
    await t.app.setMode("plan");
    await t.app.submitPrompt("make a plan", { intent: intent("plan") });
    expect(t.requests[0].tools?.map((tool) => tool.name).sort()).toEqual([
      "find",
      "grep",
      "ls",
      "read",
    ]);
    expect(JSON.stringify(t.requests[0])).toContain("Plan mode");
    await t.app.setMode("guarded");
    await t.app.submitPrompt("resume", { intent: intent("agent") });
    expect(t.requests[1].tools?.map((tool) => tool.name)).toEqual(
      expect.arrayContaining(["write", "bash", "userdemo"]),
    );
    expect(t.approvals).toEqual([]);
  } finally {
    await t.close();
  }
}, 30000);
