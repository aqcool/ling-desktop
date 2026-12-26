import { expect, spyOn, test } from "bun:test"
import { spaceTransport } from "../locations/native-space"
import { queuedLines, shiftQueue } from "./native-queue"
import { boundedPreview, chatLines, digestReply, remainingDigest, turnTasks, runAnswer, createNativeHost, workspaceAttachment } from "./native-host"

test("native history follows server order and leaves reasoning out of the transcript", () => {
  const lines = chatLines([
    { type: "idle", id: "r", error: { message: "Interrupted" } },
    {
      type: "assistant",
      id: "a",
      content: [
        { type: "reasoning", text: "hidden" },
        { type: "text", text: "reply" },
        { type: "tool", name: "read", state: { status: "completed" } },
      ],
    },
    { type: "user", id: "q", text: "question" },
  ])
  expect(lines.map(({ kind, text }) => [kind, text])).toEqual([
    ["user", "question"],
    ["assistant", "reply"],
    ["error", "Interrupted"],
  ])
  expect(lines[1]?.tools).toEqual(["read"])
  expect(() => chatLines([{ type: "assistant", id: "a" }])).toThrow()

  const error = { type: "provider.free-limit", message: "No free usage left" }
  const failures = chatLines([
    { type: "idle", id: "i3", error: { ...error, type: "provider.other" } },
    { type: "assistant", id: "a3", content: [], error },
    { type: "user", id: "q3", text: "retry" },
    { type: "idle", id: "i2", error },
    { type: "assistant", id: "a2", content: [], error },
    { type: "user", id: "q2", text: "retry" },
    { type: "idle", id: "i1", error },
    { type: "assistant", id: "a1", content: [{ type: "text", text: "partial" }], error },
  ])
  expect(failures.map((line) => line.id)).toEqual(["a1", "a1-error", "q2", "a2-error", "q3", "a3-error", "i3-error"])
  expect(failures[1]?.freeLimit).toBe(true)
  expect(failures.at(-1)?.freeLimit).toBe(false)
})

test("workspace relocations and composer selection changes stay out of native chat history", () => {
  const lines = chatLines([
    { type: "model-switched", id: "model", model: { id: "m2", providerID: "p" } },
    { type: "agent-switched", id: "agent", agent: "build" },
    { type: "location-switched", id: "move2", location: { directory: "/ios/updated/workspace" } },
    { type: "location-switched", id: "move1", location: { directory: "/ios/previous/workspace" } },
    { type: "skill", id: "skill", name: "debug" },
    { type: "assistant", id: "answer", content: [{ type: "text", text: "Hello" }] },
    { type: "user", id: "question", text: "Hi" },
  ])
  expect(lines.map(({ id, text }) => [id, text])).toEqual([["question", "Hi"], ["answer", "Hello"]])
})

test("a next cursor alone does not imply older messages in a native conversation", async () => {
  const item = { id: "s", directory: "/project", time: {} }
  const rows = ["new", "old"].map((id) => ({ type: "user", id, text: id }))
  const fetch = spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const url = new URL(input instanceof Request ? input.url : input.toString())
    if (url.pathname === "/api/session/s/message")
      return Response.json({ data: rows.slice(0, Number(url.searchParams.get("limit"))), cursor: { next: "last" } })
    if (url.pathname === "/api/session/s")
      return Response.json({ data: { id: item.id, time: {}, location: { directory: item.directory } } })
    if (url.pathname === "/api/session/active") return Response.json({ data: {} })
    return Response.json({ data: [] })
  })
  try {
    const host = createNativeHost("https://host.test", globalThis.fetch)
    const signal = new AbortController().signal
    const first = await host.read(item, signal, 1)
    expect(first.older).toBe(true)
    expect(first.lines.map((line) => line.id)).toEqual(["new"])
    const all = await host.read(item, signal, 2)
    expect(all.older).toBe(false)
    expect(all.lines.map((line) => line.id)).toEqual(["old", "new"])
  } finally {
    fetch.mockRestore()
  }
})

test("an iOS app update restores only the previous local workspace and waits for the move before loading", async () => {
  const directory = "/private/var/mobile/Containers/Data/Application/12345678-1234-1234-1234-123456789abc/Library/Application Support/LingEngine/workspace"
  const old = directory.replace("12345678-", "87654321-")
  let location = old
  let moves = 0
  const record = () => ({ id: "s", time: {}, location: { directory: location } })
  const fetch = spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input.toString())
    const path = url.pathname
    if (path === "/api/session" && !url.searchParams.has("cursor"))
      return Response.json({
        data: [{ ...record(), id: "other", location: { directory: "/unrelated" } }],
        cursor: { next: "second" },
      })
    if (path === "/api/session" && url.searchParams.get("cursor") === "second")
      return Response.json({
        data: [
          record(),
          { ...record(), id: "subfolder", location: { directory: old + "/folder" } },
          { ...record(), id: "foreign", location: { directory: old.replace("/mobile/", "/other/") } },
        ],
        cursor: {},
      })
    if (path === "/api/session/s") return Response.json({ data: record() })
    if (path === "/api/session/active") return Response.json({ data: {} })
    if (path === "/api/session/s/move") {
      expect(JSON.parse(String(init?.body))).toEqual({ directory })
      moves++
      location = directory
      return new Response(null, { status: 204 })
    }
    if (location !== directory) throw new Error("Missing old directory")
    return Response.json({ data: [], cursor: {} })
  })
  try {
    const host = createNativeHost("http://127.0.0.1", globalThis.fetch, directory)
    const signal = new AbortController().signal
    const page = await host.list(signal)
    expect(page.items.map((row) => row.id)).toEqual(["s"])
    expect(moves).toBe(0)
    const item = page.items[0]
    if (!item) throw new Error("Missing session")
    location = old + "/unrelated"
    await expect(host.read(item, signal, 60)).rejects.toThrow("Session changed")
    expect(moves).toBe(0)
    location = old
    expect((await host.read(item, signal, 60)).current.directory).toBe(directory)
    await host.read(item, signal, 60)
    expect(moves).toBe(1)
  } finally {
    fetch.mockRestore()
  }
})

test("moving a session to another folder blocks the prompt before submission", async () => {
  const requests: string[] = []
  const fetch = spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
    requests.push(init?.method ?? "GET")
    return Response.json({ data: { id: "s", time: {}, location: { directory: "/other" } } })
  })
  try {
    const host = createNativeHost("https://host.test", globalThis.fetch)
    const item = { id: "s", directory: "/project", time: {} }
    await expect(host.send(item, "m", "hello", new AbortController().signal)).rejects.toThrow("Session changed")
    expect(requests).toEqual(["GET"])
  } finally {
    fetch.mockRestore()
  }
})

test("an attachment belongs to its workspace and cannot inject URL delimiters", () => {
  expect(workspaceAttachment("/my work", "a#b?.txt").uri).toBe("file:///my%20work/a%23b%3F.txt")
  for (const path of ["../other", "/absolute", "foo/./a", "x\\..\\secret", "C:/other"]) {
    expect(() => workspaceAttachment("/my work", path)).toThrow()
  }
})

test("preview cancels an oversized stream without waiting for EOF", async () => {
  let cancelled = false
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array(512 * 1024).fill(65))
      controller.enqueue(new Uint8Array([66]))
    },
    cancel() {
      cancelled = true
    },
  })
  await expect(boundedPreview(new Response(body))).rejects.toThrow("Unsupported preview")
  expect(cancelled).toBe(true)
})

test("activity resolves sessions outside the loaded history and keeps unrelated successes", async () => {
  const fetch = spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const path = new URL(input instanceof Request ? input.url : input.toString()).pathname
    if (path === "/api/session/active")
      return Response.json({ data: { running: { type: "running" }, missing: { type: "running" } } })
    if (path === "/api/sessions/status")
      return Response.json({
        serverTime: 1,
        sessions: {},
        pending: {
          waiting: { permissions: [{ id: "p", sessionID: "waiting", action: "read", resources: ["doc"] }], forms: [] },
        },
      })
    if (path === "/api/session/missing") return new Response(null, { status: 503 })
    return Response.json({ data: { id: path.split("/").pop(), time: {}, location: { directory: "/work" } } })
  })
  try {
    const host = createNativeHost("https://host.test", globalThis.fetch)
    const state = await host.activity(new AbortController().signal)
    expect(state.items.map((item) => item.id)).toEqual(["waiting", "running"])
    expect(state.pending.has("waiting")).toBe(true)
    expect(state.complete).toBe(false)
  } finally {
    fetch.mockRestore()
  }
})

test("native skill removal forwards the exact installation and refuses a missing source", async () => {
  const paths: URL[] = []
  const fetch = spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    paths.push(new URL(typeof input === "string" ? input : "url" in input ? input.url : input.href))
    if (paths.length === 1) return Response.json({ sources: { md: { scope: "project", source: "opencode", path: "/repo/.opencode/skill/review/SKILL.md" } } })
    return Response.json({ success: true })
  })
  try {
    const { settings } = createNativeHost("https://host.test", globalThis.fetch)
    const signal = new AbortController().signal
    await expect(settings.save("/repo", "skills", "review", "DELETE", { scope: "user" }, signal)).rejects.toThrow()
    const { scope, source, installationId } = await settings.entity("/repo","skills","review",signal)
    expect(installationId).toBe("root:/repo/.opencode/skill")
    const location = { scope, source, installationId }
    await settings.save("/repo", "skills", "review", "DELETE", location, signal)
    expect(paths).toHaveLength(2)
    expect(Object.fromEntries(paths[1].searchParams)).toEqual({ directory: "/repo", ...location })
  } finally {
    fetch.mockRestore()
  }
})

test("native phone preferences never fall back to a computer or another workspace", async () => {
  const reads: string[] = []
  const { settings } = createNativeHost("http://127.0.0.1", globalThis.fetch, "/phone", async (op) => {
    reads.push(op.resource)
    return { text: "Private instructions" }
  })
  const signal = new AbortController().signal
  await expect(settings.profile(signal)).rejects.toThrow()
  await expect(settings.instructions("/wrong", signal)).rejects.toThrow()
  expect(await settings.instructions("/phone", signal)).toBe("Private instructions")
  expect(reads).toEqual(["behavior"])
})

test("a lost AGENTS.md receipt only updates the mirror when the computer confirms the submitted content", async () => {
  const writes: string[] = []
  let saved = "new\n"
  const fetch = spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    if (init?.method !== "PUT") return Response.json({ content: saved, exists: true })
    const url = new URL(typeof input === "string" ? input : "url" in input ? input.url : input.href)
    writes.push(url.pathname)
    if (url.pathname.endsWith("/agents-md")) throw new Error("Disconnected")
    return new Response(null, { status: 204 })
  })
  try {
    const { settings } = createNativeHost("https://host.test", globalThis.fetch)
    const signal = new AbortController().signal
    await settings.writeInstructions("/repo", "new", "old", signal)
    saved = "changed elsewhere"
    await expect(settings.writeInstructions("/repo", "new", "old", signal)).rejects.toThrow()
    expect(writes).toEqual(["/api/behavior/agents-md", "/api/behavior/settings", "/api/behavior/agents-md"])
  } finally {
    fetch.mockRestore()
  }
})

test("mobile push respects delivery restrictions and requires explicit server receipts", async () => {
  const calls: string[] = []
  const replies = [{ localOnly: true }, {}, { localOnly: false }, { ok: true, localOnly: true }, { ok: true }, { ok: false }]
  const fetch = spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    calls.push(init?.method + " " + String(input))
    if (init?.method !== "GET") {
      expect(JSON.parse(String(init?.body))).toEqual({ token: "device", platform: "android", environment: "production" })
    }
    return Response.json(replies.shift())
  })
  try {
    const { settings } = createNativeHost("https://host.test", globalThis.fetch)
    const signal = new AbortController().signal
    const subscribe = (enabled: boolean) => settings.pushSubscription("device", "android", "production", enabled, signal)
    expect(await settings.pushAllowed(signal)).toBe(false)
    await expect(settings.pushAllowed(signal)).rejects.toThrow()
    expect(await settings.pushAllowed(signal)).toBe(true)
    expect(await subscribe(true)).toBe(false)
    expect(await subscribe(true)).toBe(true)
    await expect(subscribe(false)).rejects.toThrow()
    expect(calls).toEqual([
      ...Array(3).fill("GET https://host.test/api/push/delivery"),
      ...Array(2).fill("POST https://host.test/api/push/apns-token"),
      "DELETE https://host.test/api/push/apns-token",
    ])
  } finally {
    fetch.mockRestore()
  }
})

test("native turn keeps tool details and reasoning in display order without copying them into reply text", () => {
  const tool = {
    type: "tool", id: "call", name: "read",
    state: { status: "completed", input: { path: "a.txt" }, metadata: { size: 1 }, content: [{ type: "text", text: "A" }] },
  }
  const content = [{ type: "reasoning", text: "draft" }, tool, { type: "text", text: "answer" }]
  const time = { created: 1, firstToken: 2, completed: 3 }
  const files = [{ mime: "text/plain", name: "a.txt", data: "QQ==" }]
  const lines = chatLines([
    { type: "assistant", id: "a", time, content, cost: 0.02 },
    { type: "user", id: "q", text: "read", files },
  ])
  expect(lines[0]?.attachments).toEqual(files)
  expect(lines[1]).toMatchObject({ parts: content, time, text: "answer", cost: 0.02 })
})

test("partial reads keep valid queued prompts and never export inherited side conversation messages", async () => {
  const item = { id: "s", directory: "/project", time: {} }
  const fetch = spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const path = new URL(input instanceof Request ? input.url : input.toString()).pathname
    if (path === "/api/session/s") return Response.json({ data: {
      id: "s", time: {}, location: { directory: item.directory },
      metadata: { ling: { kind: "btw", btwBoundaryMessageID: "old" } },
    } })
    if (path === "/api/session/s/message") return Response.json({
      data: ["new", "old"].map((id) => ({ type: "user", id, text: id })), cursor: { next: "older" },
    })
    if (path === "/api/session/active") return new Response(null, { status: 403 })
    if (path === "/api/session/s/inbox") return Response.json({ data: [
      { id: "bad", type: "user", sessionID: "s" },
      { id: "q", type: "user", sessionID: "s", payload: { text: "more" }, delivery: "queue" },
    ] })
    return Response.json({ data: [] })
  })
  try {
    const host = createNativeHost("https://host.test", globalThis.fetch)
    const signal = new AbortController().signal
    const data = await host.read(item, signal, 5)
    expect(data.active).toBeUndefined()
    expect(data.issues).toContain("activity")
    expect(data.issues).toContain("queue")
    expect(data.lines.map((line) => line.id)).toEqual(["new", "q"])
    expect(data.older).toBe(false)
    expect((await host.history(item, signal)).map((line) => line.id)).toEqual(["new"])
  } finally {
    fetch.mockRestore()
  }
})

test("a stale parent view cannot send to a session that has become an operator child", async () => {
  const item = { id: "s", directory: "/project", time: {} }
  const writes: string[] = []
  const fetch = spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const method = init?.method ?? (input instanceof Request ? input.method : "GET")
    if (method !== "GET") writes.push(method)
    return Response.json({ data: {
      id: item.id, time: {}, location: { directory: item.directory },
      metadata: { ling: { kind: "operator-child", parentID: "parent" } },
    } })
  })
  try {
    const api = createNativeHost("https://host.test", globalThis.fetch)
    await expect(api.send(item, "m", "hello", new AbortController().signal)).rejects.toThrow()
    expect(writes).toHaveLength(0)
  } finally {
    fetch.mockRestore()
  }
})

test("the mobile command renderer uses session variables and scoped prompt overrides", async () => {
  const { expandSessionCommand } = await import("./session-prompts")
  const overrides = { "session.summary.visible": "Summary{{topic_line}}", "session.summary.instructions": "Keep the original" }
  const result = expandSessionCommand("summary", "UI", "s", overrides)
  expect(result.text).toContain("UI")
  expect(result.instructions).toBe("Keep the original")
  expect(() => expandSessionCommand("summary", "UI", "", overrides)).toThrow()
})

test("the next send removes only orphaned context created by this phone", async () => {
  const item = { id: "s", directory: "/project", time: {} }
  const cancelled: string[] = []
  let saved: [string, string[]][] = [["failed", ["orphan"]], ["accepted", ["kept"]]]
  const fetch = spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const path = new URL(input instanceof Request ? input.url : input.toString()).pathname
    if (path === "/api/session/s") return Response.json({ data: {
      id: "s", time: {}, location: { directory: item.directory },
    } })
    if (path === "/api/session/s/inbox") return Response.json({ data: [
      ...["orphan", "kept", "other-device"].map(id => ({ id, type: "synthetic", sessionID: "s", payload: { text: id } })),
      { id: "accepted", type: "user", sessionID: "s", payload: { text: "accepted" } },
    ] })
    if (path.includes("/inbox/")) {
      cancelled.push(path)
      return new Response(null, { status: 204 })
    }
    return Response.json({ data: { id: "new", type: "user", sessionID: "s", payload: { text: "continue" } } })
  })
  try {
    const host = createNativeHost("https://host.test", globalThis.fetch, undefined, undefined, {
      read: () => saved,
      write: (_, rows) => { saved = rows },
    })
    await host.send(item, "new", "continue", new AbortController().signal)
    expect(cancelled).toEqual(["/api/session/s/inbox/orphan"])
    expect(saved).toEqual([])
  } finally {
    fetch.mockRestore()
  }
})

test("paired queue moves preserve the sending item, all ids and the other sessions", () => {
  const target = {id: "s", directory: "/project"}
  const items = ["sending", "a", "b"].map(id => ({id, content: id, text: id, attachments: []}))
  const value = { revision: 1, sessions: [
    {sessionId: "unrelated", items: null},
    {sessionId: "s", directory: "/project", sendingId: "sending", items},
  ] }
  const lines = queuedLines(target, value)
  const entry = lines[1]?.queued
  if (!entry) throw new Error("Missing queue row")
  expect(() => shiftQueue(entry,"up")).toThrow()
  expect(shiftQueue(entry,"down")).toEqual(["sending","b","a"])
  expect(entry.order).toEqual(["sending","a","b"])
  expect(() => queuedLines({...target,directory:"/other"},value)).toThrow()
})

test("fusion stays on the submitted turn even when another client followed up", () => {
  expect(runAnswer([
    {kind:"user", id:"request", text:"", attachments:[{name:"capture.png", mime:"image/png"}]},
    {kind:"assistant", id:"a1", text:"original"},
    {kind:"user", id:"followup", text:"another task"},
    {kind:"assistant", id:"a2", text:"unrelated"},
  ],"request")).toEqual({prompt:"capture.png", answer:"original"})
})

test("space requests pin global reads and reject conflicting directory routes before transport", async () => {
  const space={id:"123456abcdef",name:"test",directory:"/spaces/123456abcdef/project"}
  const calls:string[]=[]
  const transport=spaceTransport(space,async (input,init)=>{
    calls.push(String(input))
    expect(new Headers(init?.headers).get("x-opencode-directory")).toBe(encodeURIComponent(space.directory))
    return Response.json({})
  })
  await transport("https://paired.test/api/session/active")
  await expect(transport("https://paired.test/api/session?directory=/outside")).rejects.toThrow()
  await expect(transport("https://paired.test/api/session",{headers:{"x-opencode-directory":encodeURIComponent(space.directory+"/../../../elsewhere")}})).rejects.toThrow()
  for (const invalid of ["\0", "\t", "\u001f", "%", "\\"]) {
    const directory = encodeURIComponent(space.directory + "/" + invalid)
    await expect(transport("https://paired.test/api/session?directory=" + directory)).rejects.toThrow()
  }
  expect(calls).toEqual(["https://paired.test/api/spaces/123456abcdef/session/active"])
})

test("native guest worktrees hide only marked integration checkouts and the project itself", async () => {
  const worktrees = [
    { path: "/repo" }, { path: "/a", integrateCheckout: false }, { path: "/b" }, { path: "/tmp", integrateCheckout: true },
  ]
  const host = createNativeHost("https://host.test", async () => Response.json({ projects: [{ directory: "/repo", worktrees }] }))
  const listed = await host.guestWorktrees("/repo", new AbortController().signal)
  expect(listed.map((row) => row.directory)).toEqual(["/a", "/b"])
})

test("the computer session list excludes space sessions even on an older merging server", async () => {
  const fetch=spyOn(globalThis,"fetch").mockImplementation(async input=>{
    const url=new URL(input instanceof Request?input.url:input.toString())
    expect(url.searchParams.get("origin")).toBe("own")
    return Response.json({data:[
      {id:"space",time:{},location:{directory:"/spaces/123456abcdef/project"}},
      {id:"computer",time:{},location:{directory:"/project"}},
    ],cursor:{}})
  })
  try {
    const page=await createNativeHost("https://host.test",globalThis.fetch).list(new AbortController().signal)
    expect(page.items.map(item=>item.id)).toEqual(["computer"])
  } finally {
    fetch.mockRestore()
  }
})

test("overlapping reasoning and text keep separate ordinal zero buffers",async()=>{
  const events=[
    ["text.started"], ["text.delta","first"], ["reasoning.started"], ["reasoning.delta","hidden"],
    ["text.delta"," second"], ["reasoning.ended"], ["text.delta"," third"], ["text.ended"],
  ].map(([name,delta])=>"data: "+JSON.stringify({type:"session."+name,data:{sessionID:"s",assistantMessageID:"a",ordinal:0,delta}})+"\n\n")
  const fetch=spyOn(globalThis,"fetch").mockImplementation(async()=>new Response(events.join(""),{headers:{"content-type":"text/event-stream"}}))
  try {
    const received:string[]=[]
    const host=createNativeHost("https://host.test",globalThis.fetch)
    const ctrl=new AbortController()
    await host.watch({id:"s",directory:"/project",time:{}},ctrl.signal,()=>{},(_,text,reasoning)=>{
      received.push((reasoning?"reasoning:":"text:")+text)
      if (text==="first second third") ctrl.abort()
    })
    expect(received).toEqual(["text:first","reasoning:hidden","text:first second","text:first second third"])
  } finally {
    fetch.mockRestore()
  }
})

test("a later task cannot enter an automatic or code fusion", () => {
  expect(() => runAnswer([
    {kind:"user", id:"request", text:"first"},
    {kind:"assistant", id:"a1", text:"original"},
    {kind:"user", id:"followup", text:"second"},
  ], "request", true)).toThrow("follow-up")
})

test("current tasks come from the last completed todo write of this turn", () => {
  const lines = chatLines([
    {type:"assistant", id:"a", content:[{type:"tool", name:"todowrite", state:{
      status:"completed", input:{todos:[{content:"one",status:"completed",priority:"high"},{content:"two",status:"cancelled",priority:"low"}]}
    }}]},
    {type:"user", id:"q", text:"first"},
  ])
  expect(turnTasks(lines).map(item => item.content)).toEqual(["one"])
  expect(turnTasks([...lines, {kind:"user", id:"q2", text:"next"}])).toEqual([])
})

test("lead replies keep declined suggestions and notes without reusing an older question's pick", () => {
  const question = { id:"q", title:"How?", question:"", about:"", options:[{label:"A"}], at:2 }
  const reply = digestReply({questions:[question], tracks:[], news:[], suggestions:["next"], updatedAt:2}, {
    answers:new Map([["q@1", {pick:"A"}], ["q@2", {note:"  explain first  "}]]),
    suggestions:new Map([["next",false],["removed",true]]),
  })
  expect(reply).toEqual({answers:[{id:"q", at:2, question:"How?", note:"explain first"}], suggestions:[{item:"next",accepted:false}]})
})

test("a later digest may offer a suggestion again but keeps the original question answered", () => {
  const question = { id:"q", title:"How?", question:"", about:"", options:[], at:2 }
  const digest = {questions:[question], tracks:[], news:[], suggestions:["next"], updatedAt:2}
  const lines = chatLines([{id:"r", type:"synthetic", text:"internal", time:{created:3}, metadata:{lingLeadAnswer:{
    answers:[{id:"q",at:2,question:"How?",note:"explain"}],suggestions:[{item:"next",accepted:false}]
  }}}])
  expect(lines[0].text).toContain("explain")
  expect(remainingDigest(digest,lines).suggestions).toEqual([])
  expect(remainingDigest({...digest,updatedAt:4},lines)).toMatchObject({questions:[],suggestions:["next"]})
})

test("a lost lead reply receipt is reconciled against the same message before reporting failure", async () => {
  const calls: string[] = []
  const digest = {questions:[], tracks:[], news:[], suggestions:["next"], updatedAt:2}
  const fetch = spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const path = new URL(input instanceof Request ? input.url : input.toString()).pathname
    if (path === "/api/session/s") return Response.json({data: {
      id:"s", time:{}, location:{directory:"/project"}, metadata:{ling:{lead:{at:1,digest}}}
    }})
    if (path === "/api/ling/control") {
      const { input:action } = JSON.parse(String(init?.body))
      calls.push(action.messageId)
      return Response.json(action.remove ? { confirmed:true } : { answered:[] })
    }
    return new Response(null, {status:503})
  })
  try {
    const host = createNativeHost("https://host.test", globalThis.fetch)
    await host.leadAnswer({id:"s",directory:"/project",time:{},digest},
      {answers:[], suggestions:[{item:"next",accepted:true}]},new AbortController().signal)
    expect(calls[0]).toBeTruthy()
    expect(calls).toEqual([calls[0],calls[0]])
  } finally { fetch.mockRestore() }
})

test("phone project and tool settings use the private channel and reject other workspaces", async () => {
  const reads: string[] = []
  const host = createNativeHost("http://127.0.0.1", globalThis.fetch, "/phone", async (op) => {
    reads.push(op.resource)
    if (op.resource === "project-context") return { notes: [], todos: [] }
    if (op.resource === "magic-prompts") return { overrides: { "session.debug.visible": "Investigate" } }
    if (op.resource === "agent-tools") return {
      agentRenderToolEnabled: true, agentKnowledgeToolEnabled: true,
      agentWorkflowToolEnabled: op.value?.enabled, restart: true,
    }
    throw new Error("Unexpected request")
  })
  const signal = new AbortController().signal
  await expect(host.projectContext("/wrong", signal)).rejects.toThrow()
  await expect(host.projectStarters("/wrong", signal)).rejects.toThrow()
  expect(await host.projectContext("/phone", signal)).toEqual({ notes: [], todos: [] })
  expect(await host.settings.prompts(signal)).toEqual({ "session.debug.visible": "Investigate" })
  expect(await host.settings.agentTools(signal, { name: "agentWorkflowToolEnabled", enabled: true }))
    .toMatchObject({ agentWorkflowToolEnabled: true, restart: true })
  expect(reads).toEqual(["project-context", "magic-prompts", "agent-tools"])
})
