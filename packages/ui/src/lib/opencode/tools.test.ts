import { describe, expect, test } from "bun:test"

import { askedQuestions } from "./questionInput"
import { scriptCards } from "./script-cards"
import {
  patchInputFiles,
  isQuestionTool,
  carriesFileDiffs,
  executeOutputTruncation,
  executeScript,
  executeToolCalls,
  executeHasBackgroundableWork,
  isExplorationTool,
  isFileChangeTool,
  isShellTool,
  isSubagentTool,
  isWebTool,
  normalizeToolName,
  lingToolCall,
  soleNamedCall,
  soleDirectCall,
  directToolName,
  executeNamespace,
  renderedPage,
  requestedSecret,
  requestedSecretForget,
  requestedSecretRun,
  lingCallSummary,
  secretRunCommandLine,
  subagentSessionId,
  todoWriteItems,
  toolDescription,
  toolFileDiffs,
  toolInputPath, isShownInPlace, proposedWorkflowRunId, generatedImagePaths } from "./tools"
import type { Metadata, ToolInput, ToolPart, ToolState } from "./model"

describe("tool identity", () => {
  test("recognizes the v2 names, not the v1 ones", () => {
    expect(isShellTool("shell")).toBe(true)
    expect(isShellTool("bash")).toBe(false)
    expect(isSubagentTool("subagent")).toBe(true)
    expect(isSubagentTool("task")).toBe(false)
    expect(isFileChangeTool("patch")).toBe(true)
    expect(isFileChangeTool("apply_patch")).toBe(false)
    expect(isExplorationTool("list")).toBe(false)
    expect(isExplorationTool("grep")).toBe(true)
    expect(isWebTool("webfetch")).toBe(true)
    expect(isQuestionTool("question")).toBe(true)
  })

  test("normalizes namespaced and deduplicated names", () => {
    expect(normalizeToolName("opencode.session_rename")).toBe("session_rename")
    expect(normalizeToolName(" Shell:2 ")).toBe("shell")
    expect(isShellTool("runtime.shell:3")).toBe(true)
    expect(normalizeToolName(undefined)).toBe("")
  })

  test("only edit and patch results carry per-file diffs", () => {
    expect(carriesFileDiffs("edit")).toBe(true)
    expect(carriesFileDiffs("patch")).toBe(true)
    expect(carriesFileDiffs("write")).toBe(false)
  })
})

describe("tool input and metadata", () => {
  test("reads the v2 path key and the legacy ones MCP tools use", () => {
    expect(toolInputPath({ path: "src/a.ts" })).toBe("src/a.ts")
    expect(toolInputPath({ filePath: "src/b.ts" })).toBe("src/b.ts")
    expect(toolInputPath({ file_path: "src/c.ts" })).toBe("src/c.ts")
    expect(toolInputPath({})).toBe(undefined)
  })

  test("parses FileDiff.Info entries and drops malformed ones", () => {
    const files = toolFileDiffs({
      files: [
        { file: "a.ts", patch: "@@", additions: 2, deletions: 1, status: "modified" },
        { patch: "@@" },
        null,
      ],
    })

    expect(files).toEqual([{ file: "a.ts", patch: "@@", additions: 2, deletions: 1, status: "modified" }])
  })

  test("reads the subagent child session from metadata", () => {
    expect(subagentSessionId({ sessionID: "ses_child", status: "running" })).toBe("ses_child")
    expect(subagentSessionId({})).toBe(undefined)
  })
})

describe("tool row description", () => {
  test("Ling tools show their action and the detail that tells calls apart", () => {
    expect(toolDescription("ling", {
      action: "session.link",
      parameters: { sessionId: "ses_1", link: { identifier: "#3998", title: "Keep PR badges after rebases", url: "https://x", kind: "change" } },
    }, undefined)).toEqual({ kind: "text", value: "session.link · #3998 Keep PR badges after rebases" })
    expect(toolDescription("ling", { action: "session.unlink", parameters: { identifier: "ENG-7" } }, undefined))
      .toEqual({ kind: "text", value: "session.unlink · ENG-7" })
    expect(toolDescription("ling", {
      action: "session.send",
      parameters: { sessionId: "ses_1", prompt: "Addition from the maintainer\nmore" },
    }, undefined)).toEqual({ kind: "text", value: "session.send · Addition from the maintainer" })
    expect(toolDescription("ling_memory", { action: "memory.save", parameters: { title: "Drafts rule" } }, undefined))
      .toEqual({ kind: "text", value: "memory.save · Drafts rule" })
    expect(toolDescription("ling_web", { action: "browser.snapshot", parameters: {} }, undefined))
      .toEqual({ kind: "text", value: "browser.snapshot" })
    expect(toolDescription("ling_notify", { title: "Review ready" }, undefined))
      .toEqual({ kind: "text", value: "Review ready" })
    expect(toolDescription("ling_usage", { action: "usage.read", parameters: { providerId: "claude" } }, undefined))
      .toEqual({ kind: "text", value: "usage.read · claude" })
    expect(toolDescription("ling_usage", { action: "usage.read", parameters: {} }, undefined))
      .toEqual({ kind: "text", value: "usage.read" })
    const longLabel = `session.unlink · ${"e".repeat(120)}`
    expect(toolDescription("ling", { action: "session.unlink", parameters: { identifier: "e".repeat(120) } }, undefined))
      .toEqual({ kind: "text", value: longLabel.slice(0, 100) })
  })

  test("shell shows the first line of the command", () => {
    expect(toolDescription("shell", { command: "git status\ngit log" }, undefined)).toEqual({
      kind: "text",
      value: "git status",
    })
    const longCommand = `ls -la ${"a".repeat(210)}`
    expect(toolDescription("shell", { command: longCommand }, undefined))
      .toEqual({ kind: "text", value: longCommand })
    expect(toolDescription("shell", { command: "b".repeat(500) }, undefined))
      .toEqual({ kind: "text", value: "b".repeat(400) })
    expect(toolDescription("shell", { command: `${"c".repeat(399)}😀 tail` }, undefined))
      .toEqual({ kind: "text", value: "c".repeat(399) })
  })

  test("subagent shows the 3-5 word label the model wrote", () => {
    expect(toolDescription("subagent", { agent: "Explore", description: "Find the tool renderers" }, undefined))
      .toEqual({ kind: "text", value: "Find the tool renderers" })
  })

  test("file tools show their path, patch shows its files", () => {
    expect(toolDescription("edit", { path: "src/a.ts" }, undefined)).toEqual({ kind: "path", value: "src/a.ts" })
    expect(toolDescription("read", { path: "src/a.ts" }, undefined)).toEqual({ kind: "path", value: "src/a.ts" })
    expect(toolDescription("patch", { patchText: "*** Begin" }, { files: [{ file: "src/a.ts" }] }))
      .toEqual({ kind: "path", value: "src/a.ts" })
    expect(toolDescription("patch", {}, { files: [{ file: "a.ts" }, { file: "b.ts" }] }))
      .toEqual({ kind: "files", count: 2, files: ["a.ts", "b.ts"] })
  })

  test("a patch describes itself from its own text until the tool reports its diffs", () => {
    const patchText = [
      "*** Begin Patch",
      "*** Update File: src/a.ts",
      "@@",
      "-old",
      "+new",
      "*** Add File: src/b.ts",
      "+hello",
      "*** Delete File: src/c.ts",
      "*** End Patch",
    ].join("\n")
    expect(patchInputFiles({ patchText })).toEqual(["src/a.ts", "src/b.ts", "src/c.ts"])
    expect(toolDescription("patch", { patchText }, undefined))
      .toEqual({ kind: "files", count: 3, files: ["src/a.ts", "src/b.ts", "src/c.ts"] })
    expect(toolDescription("patch", { patchText: "*** Begin Patch\n*** Update File: only.ts\n*** End Patch" }, {}))
      .toEqual({ kind: "path", value: "only.ts" })
    // Reported diffs win over the text once the tool ran.
    expect(toolDescription("patch", { patchText }, { files: [{ file: "src/a.ts" }] }))
      .toEqual({ kind: "path", value: "src/a.ts" })
  })

  test("the opencode namespace tools and skill describe their own input", () => {
    expect(toolDescription("skill", { id: "writing-for-agents" }, undefined))
      .toEqual({ kind: "text", value: "writing-for-agents" })
    expect(toolDescription("opencode.session_rename", { title: "Fix the dock" }, undefined))
      .toEqual({ kind: "text", value: "Fix the dock" })
    expect(toolDescription("opencode.session_move", { directory: "~/projects/app" }, undefined))
      .toEqual({ kind: "path", value: "~/projects/app" })
    expect(toolDescription("opencode.models", { query: "haiku" }, undefined))
      .toEqual({ kind: "text", value: "haiku" })
    expect(toolDescription("opencode.worktree_create", { name: "fix-login" }, undefined)).toEqual({ kind: "text", value: "fix-login" })
    expect(toolDescription("opencode_read_mcp_resource", { server: "docs", uri: "docs://readme" }, undefined)).toEqual({ kind: "text", value: "docs://readme" })
    expect(toolDescription("opencode.schedule_create", { prompt: "Check CI\nthen report", when: { every: "1 hour" } }, undefined)).toEqual({ kind: "text", value: "Check CI" })
    expect(toolDescription("opencode.worktree_remove", { directory: "/repo/wt" }, undefined)).toEqual({ kind: "path", value: "/repo/wt" })
    expect(toolDescription("opencode.artifact_create", { title: "Report", files: {} }, undefined)).toEqual({ kind: "text", value: "Report" })
    expect(toolDescription("opencode.models", { provider: "anthropic" }, undefined))
      .toEqual({ kind: "text", value: "anthropic" })
  })

  test("search and web tools show what they looked for", () => {
    expect(toolDescription("grep", { pattern: "getRuntime", path: "packages/ui" }, { matches: 100 }))
      .toEqual({ kind: "text", value: "getRuntime" })
    expect(toolDescription("glob", { pattern: "*" }, undefined)).toEqual({ kind: "text", value: "*" })
    expect(toolDescription("webfetch", { url: "https://example.com" }, undefined))
      .toEqual({ kind: "text", value: "https://example.com" })
    expect(toolDescription("websearch", { query: "effect schema" }, undefined))
      .toEqual({ kind: "text", value: "effect schema" })
  })

  test("question counts what it asked", () => {
    expect(toolDescription("question", { questions: [{ question: "a" }, { question: "b" }] }, undefined))
      .toEqual({ kind: "questions", count: 2 })
    expect(toolDescription("question", { questions: [{ question: "a" }] }, undefined))
      .toEqual({ kind: "questions", count: 1 })
  })

  test("question counts what OpenCode asked after repairing the model's input", () => {
    expect(askedQuestions({ questions: JSON.stringify([{ question: "a", header: "A", options: [{ label: "x" }, null] }, null]) }))
      .toEqual([{ question: "a", header: "A", options: [{ label: "x" }] }])
    expect(toolDescription("question", { questions: { question: "a" } }, undefined))
      .toEqual({ kind: "questions", count: 1 })
    expect(toolDescription("question", { questions: JSON.stringify({ question: "a" }) }, undefined))
      .toEqual({ kind: "questions", count: 1 })
    expect(toolDescription("question", { questions: "not json" }, undefined)).toBeNull()
    expect(toolDescription("question", { question: "a" }, undefined)).toBeNull()
  })

  test("todowrite counts done items and names the one in progress", () => {
    const todos = [
      { content: "Metrics format", status: "completed" },
      { content: "Fixture repo", status: "in_progress" },
      { content: "Dropped idea", status: "cancelled" },
      { content: "", status: "pending" },
      { content: "Configs", status: "later" },
    ]
    expect(toolDescription("todowrite", { todos }, undefined)).toEqual({ kind: "text", value: "1/3 · Fixture repo" })
    expect(toolDescription("todowrite", { todos: [{ content: "Only", status: "pending" }] }, undefined)).toEqual({ kind: "text", value: "0/1" })
    expect(toolDescription("todowrite", { todos: [] }, undefined)).toBe(null)
    expect(todoWriteItems({ todos })).toEqual([
      { content: "Metrics format", status: "completed" },
      { content: "Fixture repo", status: "in_progress" },
      { content: "Dropped idea", status: "cancelled" },
      { content: "Configs", status: "pending" },
    ])
    expect(todoWriteItems({})).toBe(null)
  })

  test("execute names the tools the script called, deduplicated and counted", () => {
    expect(toolDescription("execute", { code: "await linear.list_issues()" }, {
      toolCalls: [
        { tool: "linear.list_issues", status: "completed", input: { teamId: "OPE" } },
        { tool: "linear.list_issues", status: "error", input: {} },
        { tool: "linear.list_issues", status: "completed", input: {} },
        { tool: "linear.get_workspace", status: "completed" },
      ],
    })).toEqual({
      kind: "tools",
      calls: [{ name: "linear.list_issues", count: 3, completed: false, actions: [] }, { name: "linear.get_workspace", count: 1, completed: true, actions: [] }],
      overflow: 0,
    })
  })

  test("execute keeps the actions Ling calls ran, counted per tool", () => {
    const web = (action: string) => ({ tool: "ling_web", status: "completed", input: { action, parameters: {} } })
    expect(toolDescription("execute", {}, { toolCalls: [web("browser.open"), web("browser.click"), web("browser.click")] })).toEqual({
      kind: "tools",
      calls: [{ name: "ling_web", count: 3, completed: true, actions: [{ action: "browser.open", count: 1 }, { action: "browser.click", count: 2 }] }],
      overflow: 0,
    })
  })

  test("execute caps the named tools and counts the rest", () => {
    const toolCalls = ["a", "b", "c", "d", "e", "f"].map((tool) => ({ tool, status: "completed" }))
    expect(toolDescription("execute", {}, { toolCalls })).toEqual({
      kind: "tools",
      calls: [
        { name: "a", count: 1, completed: true, actions: [] },
        { name: "b", count: 1, completed: true, actions: [] },
        { name: "c", count: 1, completed: true, actions: [] },
        { name: "d", count: 1, completed: true, actions: [] },
      ],
      overflow: 2,
    })
  })

  test("execute falls back to the first line of the script while it has called nothing", () => {
    expect(toolDescription("execute", { code: "const issues = await linear.list_issues()\nreturn issues" }, {}))
      .toEqual({ kind: "text", value: "const issues = await linear.list_issues()" })
    expect(toolDescription("execute", { code: "x".repeat(500) }, undefined))
      .toEqual({ kind: "text", value: "x".repeat(400) })
    expect(toolDescription("execute", { code: `${"y".repeat(399)}😀 tail` }, undefined))
      .toEqual({ kind: "text", value: "y".repeat(399) })
    expect(toolDescription("execute", {}, undefined)).toBe(null)
  })

  test("MCP tools fall back to their own description, then a path", () => {
    expect(toolDescription("linear_get_issue", { description: "Fetch OPE-199" }, undefined))
      .toEqual({ kind: "text", value: "Fetch OPE-199" })
    expect(toolDescription("custom_tool", { path: "notes.md" }, undefined))
      .toEqual({ kind: "path", value: "notes.md" })
    expect(toolDescription("custom_tool", {}, undefined)).toBe(null)
  })
})

describe("execute call details", () => {
  test("recognizes blocking child progress and ignores invalid job markers", () => {
    expect(executeHasBackgroundableWork({ shellID: "sh_1" })).toBe(true)
    expect(executeHasBackgroundableWork({ sessionID: "ses_child", status: "running" })).toBe(true)
    expect(executeHasBackgroundableWork({ sessionID: "ses_child", status: "completed" })).toBe(false)
    expect(executeHasBackgroundableWork({ shellID: 1, sessionID: false, status: "running" })).toBe(false)
    expect(executeHasBackgroundableWork({ shellID: "  ", toolCalls: [null, { tool: "runtime.shell:3", status: "running" }] })).toBe(true)
    expect(executeHasBackgroundableWork(undefined)).toBe(false)
  })
  test("keeps order and status, serializes the input on one line, drops nameless calls", () => {
    expect(executeToolCalls({
      toolCalls: [
        { tool: "search", status: "completed", input: { query: "a\nb" } },
        { status: "error", input: {} },
        { tool: "ling_memory", status: "error" },
        { tool: "noop", status: "completed", input: {} },
      ],
    })).toEqual([
      { tool: "search", status: "completed", input: '{"query":"a\\nb"}' },
      { tool: "ling_memory", status: "error" },
      { tool: "noop", status: "completed" },
    ])
    expect(executeToolCalls({})).toEqual([])
  })

  test("reports truncation only when the tool said so", () => {
    expect(executeOutputTruncation({ truncated: true, outputPath: "/tmp/out.json" }))
      .toEqual({ outputPath: "/tmp/out.json" })
    expect(executeOutputTruncation({ truncated: true })).toEqual({})
    expect(executeOutputTruncation({ outputPath: "/tmp/out.json" })).toBe(null)
    expect(executeOutputTruncation(undefined)).toBe(null)
  })

  test("reads the script off the input", () => {
    expect(executeScript({ code: "return 1" })).toBe("return 1")
    expect(executeScript({})).toBe(undefined)
  })
})

describe("renderedPage", () => {
  const accepted = { ling: { ok: true } }
  const completed = (input: ToolInput, metadata?: Metadata): ToolState => ({ status: "completed", input, output: "", metadata, time: { start: 1, end: 2 } })
  const running = (input: ToolInput, metadata?: Metadata): ToolState => ({ status: "running", input, metadata, time: { start: 1 } })

  test("reads the page from parameters, or beside the action, once Ling accepted it", () => {
    expect(renderedPage("ling_render", completed({ action: "render.page", parameters: { html: "<p>a</p>", title: "Chart" } }, accepted)))
      .toEqual({ html: "<p>a</p>", title: "Chart", ask: { kind: "show" } })
    expect(renderedPage("ling_render", completed({ action: "render.page", html: "<p>b</p>", title: "Flat" }, accepted)))
      .toEqual({ html: "<p>b</p>", title: "Flat", ask: { kind: "show" } })
    // An explicit parameters object wins, as it does in the plugin.
    expect(renderedPage("ling_render", completed({ html: "<p>flat</p>", parameters: { html: "<p>nested</p>", title: "T" } }, accepted)))
      .toEqual({ html: "<p>nested</p>", title: "T", ask: { kind: "show" } })
  })

  test("reads a shared page's recipients and summary, and draws it only once the server accepted the share", () => {
    const input = { action: "render.page", parameters: { html: "<p>a</p>", title: "Pick", share: { recipients: ["Yulia", "Denis"], summary: "Pick a layout" } } }
    expect(renderedPage("ling_render", completed(input, accepted)))
      .toEqual({ html: "<p>a</p>", title: "Pick", ask: { kind: "show" }, share: { recipients: ["Yulia", "Denis"], summary: "Pick a layout" } })
    // A refused share (enterprise mode without a relay) keeps its ordinary row, and so does a running one.
    expect(renderedPage("ling_render", completed(input, { ling: { ok: false } }))).toBeNull()
    expect(renderedPage("ling_render", running(input))).toBeNull()
    // The server reads a share sent as JSON text, so the chat draws its card too.
    const asText = { action: "render.page", parameters: { html: "<p>a</p>", title: "Pick", share: JSON.stringify({ recipients: ["Yulia"] }) } }
    expect(renderedPage("ling_render", completed(asText, accepted))?.share).toEqual({ recipients: ["Yulia"] })
    // A model wrote action "share" with recipients beside ui; the agent tool gathers them into share, so the card is drawn.
    const beside = { action: "share", parameters: { recipients: ["bee@example.com"], expectAnswer: true, ui: "root = Text(\"Day?\")" } }
    expect(renderedPage("ling_render", completed(beside, accepted))?.share).toEqual({ recipients: ["bee@example.com"], expectAnswer: true })
  })

  test("shows a page that waits while its call runs, and its answer once it completes", () => {
    const input = { action: "render.page", parameters: { html: "<p>a</p>", title: "Pick", awaitAnswer: true } }
    expect(renderedPage("ling_render", running(input))?.ask).toEqual({ kind: "waiting" })
    expect(renderedPage("ling_render", completed(input, { ling: { ok: true, answer: { answered: true, summary: "Layout B", data: { layout: "b" } } } }))?.ask)
      .toEqual({ kind: "answered", summary: "Layout B", data: { layout: "b" } })
    expect(renderedPage("ling_render", completed(input, { ling: { ok: true, answer: { answered: false, reason: "chat" } } }))?.ask)
      .toEqual({ kind: "answered-in-chat" })
    expect(renderedPage("ling_render", completed(input, { ling: { ok: true, answer: { answered: false, reason: "chat-sent-earlier" } } }))?.ask)
      .toEqual({ kind: "chat-sent-earlier" })
    expect(renderedPage("ling_render", completed(input, { ling: { ok: true, answer: { answered: false, reason: "declined" } } }))?.ask)
      .toEqual({ kind: "declined" })
    const stopped: ToolState = { status: "error", input, error: "aborted", time: { start: 1, end: 2 } }
    expect(renderedPage("ling_render", stopped)?.ask).toEqual({ kind: "unanswered" })
  })

  test("draws a running ui page that does not wait only once the server accepted its call", () => {
    const input = { action: "render.page", parameters: { ui: "root = Stack([])", title: "Probe" } }
    const progress = (extra: Metadata) => running(input, { ling_render: { schemaVersion: 1, action: "render.page", ...extra } })
    expect(renderedPage("ling_render", running(input))).toBe(null)
    expect(renderedPage("ling_render", progress({}))).toBe(null)
    expect(renderedPage("ling_render", progress({ ok: false }))).toBe(null)
    const drawing = { html: "", ui: "root = Stack([])", title: "Probe", ask: { kind: "drawing" as const } }
    expect(renderedPage("ling_render", progress({ accepted: true }))).toEqual(drawing)
    // The last progress before the result keeps the page in place.
    expect(renderedPage("ling_render", progress({ ok: true, accepted: true }))).toEqual(drawing)
  })

  test("draws a script's page from its card once the server accepted it, and keeps the script's row before", () => {
    const script = (extra: Metadata): ToolPart => ({
      id: "part", sessionID: "ses", messageID: "msg", type: "tool", tool: "execute", callID: "call",
      state: running({ code: "" }, { toolCalls: [{
        tool: "ling_render", status: "running",
        input: { action: "render.page", parameters: { ui: "root = Stack([])", title: "Probe" } },
        metadata: { lingCallID: "call_card", ling_render: extra },
      }] }),
    })
    expect(scriptCards(script({}))).toEqual([])
    expect(scriptCards(script({ accepted: true })).map((card) => card.callID)).toEqual(["call_card"])
  })

  test("marks a page shown with answerLater once its call completed, whatever the call stored", () => {
    const input = { action: "render.page", parameters: { ui: "root = Stack([])", title: "Pick", answerLater: "true" } }
    // Its call ends when the page appears, so the page is not drawn before.
    expect(renderedPage("ling_render", running(input))).toBe(null)
    expect(renderedPage("ling_render", completed(input, accepted))?.ask).toEqual({ kind: "later" })
    expect(renderedPage("ling_render", completed(input, { ling: { ok: false } }))).toBe(null)
  })

  test("reads a ui page, which waits and is answered like an html page", () => {
    const input = { action: "render.page", parameters: { ui: "root = Stack([])", title: "Pick", awaitAnswer: true } }
    expect(renderedPage("ling_render", running(input))).toEqual({ html: "", ui: "root = Stack([])", title: "Pick", ask: { kind: "waiting" } })
    expect(renderedPage("ling_render", completed(input, { ling: { ok: true, answer: { answered: false, reason: "ui-not-drawn" } } }))?.ask)
      .toEqual({ kind: "not-drawn" })
  })

  test("waits on an awaitAnswer a harness stringified, as the plugin normalizes it", () => {
    // The plugin sends the server "true"/"false" normalized to a real boolean
    // and waits there; OpenCode stores the input as it arrived. A string read
    // as false sent the chat's page away while the call waited on an answer
    // only that page could give (2026-10-25).
    const nested = { action: "render.page", parameters: { html: "<p>a</p>", title: "Pick", awaitAnswer: "true" } }
    expect(renderedPage("ling_render", running(nested))?.ask).toEqual({ kind: "waiting" })
    const flat = { action: "render.page", html: "<p>a</p>", title: "Pick", awaitAnswer: "true" }
    expect(renderedPage("ling_render", running(flat))?.ask).toEqual({ kind: "waiting" })
    expect(renderedPage("ling_render", { status: "error", input: nested, error: "aborted", time: { start: 1, end: 2 } })?.ask)
      .toEqual({ kind: "unanswered" })
    // "false" is false: the page shows and asks nothing.
    const shown = { action: "render.page", parameters: { html: "<p>a</p>", title: "Pick", awaitAnswer: "false" } }
    expect(renderedPage("ling_render", running(shown))).toBeNull()
    expect(renderedPage("ling_render", completed(shown, accepted))?.ask).toEqual({ kind: "show" })
    // Any other value reads as absent, as the server's strict check judges it.
    const odd = { action: "render.page", parameters: { html: "<p>a</p>", title: "Pick", awaitAnswer: "yes" } }
    expect(renderedPage("ling_render", running(odd))).toBeNull()
    // An explicit parameters object wins on a conflict, as it does in the plugin.
    const conflict = { action: "render.page", awaitAnswer: "true", parameters: { html: "<p>a</p>", title: "Pick", awaitAnswer: "false" } }
    expect(renderedPage("ling_render", running(conflict))).toBeNull()
  })

  test("reads a call a harness spilled into a JSON-string action, as the plugin revives it", () => {
    // A harness serialized the whole call into `action`. The plugin revives those
    // fields and the server waits for an answer on that page, so the chat has to
    // read the same shape: reading only the top level left a waiting page
    // undrawn, and its wait ended as "the user wrote in the chat" (#6709).
    const spilled = { action: '{"awaitAnswer": true, "ui": "root = Stack([q1])"}' }
    expect(renderedPage("ling_render", running(spilled)))
      .toEqual({ html: "", ui: "root = Stack([q1])", title: "", ask: { kind: "waiting" } })
    // The call's own `parameters` object inside the spilled action is read too.
    const nested = { action: '{"parameters": {"html": "<p>a</p>", "title": "Chart"}}' }
    expect(renderedPage("ling_render", completed(nested, accepted)))
      .toEqual({ html: "<p>a</p>", title: "Chart", ask: { kind: "show" } })
    // A field the call carried itself wins over the revived one, as in the plugin.
    const carried = { action: '{"ui": "root = Stack([])", "awaitAnswer": true}', ui: "root = Stack([q1])" }
    expect(renderedPage("ling_render", running(carried))?.ui).toBe("root = Stack([q1])")
    // The call counts as waiting for the user, so the turn says so while it waits.
    expect(lingToolCall("ling_render", spilled)?.awaitsAnswer).toBe(true)
    // Anything that is not a spilled call adds nothing.
    expect(renderedPage("ling_render", completed({ action: "render.page" }, accepted))).toBeNull()
    expect(renderedPage("ling_render", completed({ action: "{not json" }, accepted))).toBeNull()
    expect(renderedPage("ling_render", completed({ action: "[1, 2]" }, accepted))).toBeNull()
  })

  test("keeps the sibling fields of a spilled action whose parameters is not an object, as the plugin does", () => {
    for (const parameters of [null, [1, 2], "x", 5]) {
      const input = { action: JSON.stringify({ awaitAnswer: true, ui: "root = Stack([q1])", parameters }) }
      expect(renderedPage("ling_render", running(input)))
        .toEqual({ html: "", ui: "root = Stack([q1])", title: "", ask: { kind: "waiting" } })
      expect(lingToolCall("ling_render", input)?.awaitsAnswer).toBe(true)
    }
  })

  test("reads a spilled action with the plugin's precedence", () => {
    // The spilled object's own parameters win over its siblings.
    const nested = { action: JSON.stringify({ html: "<p>sibling</p>", title: "Sibling", parameters: { html: "<p>nested</p>" } }) }
    expect(renderedPage("ling_render", completed(nested, accepted)))
      .toEqual({ html: "<p>nested</p>", title: "Sibling", ask: { kind: "show" } })
    // A field the call carried itself, at the top level or in its parameters, wins over the spilled one.
    const spilled = JSON.stringify({ html: "<p>spilled</p>", title: "Spilled", awaitAnswer: true })
    expect(renderedPage("ling_render", running({ action: spilled, html: "<p>own</p>" })))
      .toEqual({ html: "<p>own</p>", title: "Spilled", ask: { kind: "waiting" } })
    expect(renderedPage("ling_render", completed({ action: spilled, parameters: { title: "Own", awaitAnswer: false } }, accepted)))
      .toEqual({ html: "<p>spilled</p>", title: "Own", ask: { kind: "show" } })
  })

  test("counts a spilled waiting call as waiting only on the render tool, which revives it", () => {
    const spilled = { action: JSON.stringify({ awaitAnswer: true, ui: "root = Stack([q1])" }) }
    expect(lingToolCall("ling_render", spilled)?.awaitsAnswer).toBe(true)
    expect(lingToolCall("ling", spilled)?.awaitsAnswer).toBe(false)
    expect(lingToolCall("ling_memory", spilled)?.awaitsAnswer).toBe(false)
  })

  test("leaves a refused, unfinished, empty or foreign call to its tool row", () => {
    const input = { action: "render.page", parameters: { html: "<p>a</p>", title: "Chart" } }
    expect(renderedPage("ling_render", completed(input, { ling: { ok: false } }))).toBeNull()
    expect(renderedPage("ling_render", completed(input))).toBeNull()
    expect(renderedPage("ling_render", running(input))).toBeNull()
    expect(renderedPage("ling_render", { status: "error", input, error: "refused", time: { start: 1, end: 2 } })).toBeNull()
    expect(renderedPage("ling_render", completed({ parameters: { html: "  ", title: "Chart" } }, accepted))).toBeNull()
    expect(renderedPage("ling", completed(input, accepted))).toBeNull()
  })

  test("names a page sent without a title after its own title or first heading, as the server does", () => {
    const titled = (html: string) => renderedPage("ling_render", completed({ parameters: { html } }, accepted))?.title
    expect(titled("<title> Q3 &amp; Q4 </title><h1>Other</h1>")).toBe("Q3 & Q4")
    expect(titled("<title></title><h2>Release <b>2.4</b></h2>")).toBe("Release 2.4")
    expect(titled(`<h1>${"x".repeat(200)}</h1>`)).toBe("x".repeat(120))
    // Nothing names it: the chat shows its own word.
    expect(titled("<p>a</p>")).toBe("")
  })
})

describe("requestedSecret", () => {
  const completed = (input: ToolInput, metadata?: Metadata): ToolState => ({ status: "completed", input, output: "", metadata, time: { start: 1, end: 2 } })
  const running = (input: ToolInput): ToolState => ({ status: "running", input, time: { start: 1 } })
  const input = { action: "secret.request", parameters: { label: "Cloudflare API token", reason: "To deploy the worker.", placeholder: "cf-..." } }
  const request = { label: "Cloudflare API token", reason: "To deploy the worker.", placeholder: "cf-..." }

  test("asks while its call runs, and leaves an answered request to its tool row", () => {
    expect(requestedSecret("ling_secret", running(input))).toEqual(request)
    // Beside the action, as the plugin also accepts it.
    expect(requestedSecret("ling_secret", running({ action: "secret.request", label: "Key", reason: "Why" })))
      .toEqual({ label: "Key", reason: "Why", placeholder: undefined })
    const saved = completed(input, { ling: { ok: true, answer: { status: "saved" } } })
    expect(requestedSecret("ling_secret", saved)).toBeNull()
    expect(isShownInPlace("ling_secret", saved)).toBe(false)
    expect(lingCallSummary("ling_secret", input)).toEqual({ action: "secret.request", detail: "Cloudflare API token" })
  })

  test("leaves a refused, incomplete or foreign call to its tool row", () => {
    expect(requestedSecret("ling_secret", running({ action: "secret.request", parameters: { label: "Key" } }))).toBeNull()
    expect(requestedSecret("ling_render", running(input))).toBeNull()
  })

  test("is shown in place and always counts as waiting for the user", () => {
    expect(isShownInPlace("ling_secret", running(input))).toBe(true)
    expect(lingToolCall("ling_secret", input)?.awaitsAnswer).toBe(true)
    expect(lingToolCall("ling_secret", { action: "secret.forget" })?.awaitsAnswer).toBe(false)
    // Forgetting the project's saved secrets waits for the user's confirmation.
    expect(lingToolCall("ling_secret", { action: "secret.forget", parameters: { saved: "true" } })?.awaitsAnswer).toBe(true)
  })
})

describe("requestedSecretForget", () => {
  const running = (input: ToolInput): ToolState => ({ status: "running", input, time: { start: 1 } })

  test("draws the confirmation card only for a running forget of saved secrets", () => {
    expect(requestedSecretForget("ling_secret", running({ action: "secret.forget", saved: true }))).toBe(true)
    expect(requestedSecretForget("ling_secret", running({ action: "forget", parameters: { saved: "true" } }))).toBe(true)
    expect(isShownInPlace("ling_secret", running({ action: "secret.forget", saved: true }))).toBe(true)
    expect(requestedSecretForget("ling_secret", running({ action: "secret.forget" }))).toBe(false)
    expect(isShownInPlace("ling_secret", running({ action: "secret.forget" }))).toBe(false)
    expect(requestedSecretForget("ling_secret", { status: "completed", input: { action: "secret.forget", saved: true }, output: "", time: { start: 1, end: 2 } })).toBe(false)
  })
})

describe("requestedSecretRun", () => {
  const input = {
    action: "secret.run",
    parameters: { program: "wrangler", args: ["deploy", "my worker"], reason: "To deploy.", inputs: [{ env: "CF_TOKEN", label: "Cloudflare token" }, { env: "CF_ACCOUNT", label: "Account id" }] },
  }
  const running = (metadata?: Metadata): ToolState => ({ status: "running", input, metadata, time: { start: 1 } })
  const completed = (metadata?: Metadata): ToolState => ({ status: "completed", input, output: "", metadata, time: { start: 1, end: 2 } })

  test("draws the card while the call runs, and leaves a finished run to its tool row", () => {
    expect(requestedSecretRun("ling_secret", running())).toEqual({
      reason: "To deploy.",
      program: "wrangler",
      command: "wrangler deploy 'my worker'",
      fields: [{ env: "CF_TOKEN", label: "Cloudflare token", placeholder: undefined }, { env: "CF_ACCOUNT", label: "Account id", placeholder: undefined }],
    })
    expect(isShownInPlace("ling_secret", running())).toBe(true)
    const finished = completed({ ling: { ok: true, answer: { status: "ran", outcome: "exited", exitCode: 0 } } })
    expect(requestedSecretRun("ling_secret", finished)).toBeNull()
    expect(isShownInPlace("ling_secret", finished)).toBe(false)
    // The row names the command it ran.
    expect(lingCallSummary("ling_secret", input)).toEqual({ action: "secret.run", detail: "wrangler deploy 'my worker'" })
  })

  test("leaves a refused call and other actions to their own rendering", () => {
    expect(requestedSecretRun("ling_secret", completed({ ling: { ok: false } }))).toBeNull()
    expect(requestedSecretRun("ling_secret", { status: "running", input: { action: "secret.request", label: "Key", reason: "Why" }, time: { start: 1 } })).toBeNull()
    // A run is not drawn as a file request, even when it carries a label.
    expect(requestedSecret("ling_secret", { status: "running", input: { ...input, parameters: { ...input.parameters, label: "x" } }, time: { start: 1 } })).toBeNull()
  })

  test("shows characters that would hide or reorder the command line", () => {
    expect(secretRunCommandLine("echo", [`a${String.fromCharCode(0x202e)}b`])).toBe("echo 'a\\u{202E}b'")
  })
})

describe("proposedWorkflowRunId", () => {
  const completed = (output: string, tool = "ling_workflow"): [string, ToolState] => [tool, { status: "completed", input: { action: "workflow.run" }, output, time: { start: 1, end: 2 } }]
  type Envelope = { ok: boolean; action: string; data?: { runId: string; state?: string }; error?: { message: string } }
  const envelope = (body: Envelope) => JSON.stringify({ schemaVersion: 1, ...body })

  test("reads the run a workflow.run call proposed, which the chat draws in place of the row", () => {
    const call = completed(envelope({ ok: true, action: "workflow.run", data: { runId: "wf_one", state: "awaiting-approval" } }))
    expect(proposedWorkflowRunId(...call)).toBe("wf_one")
    expect(isShownInPlace(...call)).toBe(true)
  })

  test("leaves other actions, refusals and other tools to their rows", () => {
    expect(proposedWorkflowRunId(...completed(envelope({ ok: true, action: "workflow.status", data: { runId: "wf_one" } })))).toBeNull()
    expect(proposedWorkflowRunId(...completed(envelope({ ok: false, action: "workflow.run", error: { message: "bad script" } })))).toBeNull()
    expect(proposedWorkflowRunId(...completed("not json"))).toBeNull()
    expect(proposedWorkflowRunId(...completed(envelope({ ok: true, action: "workflow.run", data: { runId: "wf_one" } }), "ling"))).toBeNull()
  })
})

describe("generatedImagePaths", () => {
  const completed = (output: string, tool = "ling_image"): [string, ToolState] => [tool, { status: "completed", input: { prompt: "a cat" }, output, time: { start: 1, end: 2 } }]
  const envelope = (ok: boolean, paths: string[]) => JSON.stringify({ schemaVersion: 1, ok, action: "image.generate", data: { images: paths.map((path) => ({ path, mime: "image/png" })) } })

  test("reads the files an image.generate call saved, which the chat draws in place of the row", () => {
    const call = completed(envelope(true, ["/tmp/opencode/generated-images/a.png", "/repo/b.png"]))
    expect(generatedImagePaths(...call)).toEqual(["/tmp/opencode/generated-images/a.png", "/repo/b.png"])
    expect(isShownInPlace(...call)).toBe(true)
  })

  test("leaves refusals, running calls and other tools to their rows", () => {
    expect(generatedImagePaths(...completed(envelope(false, ["/tmp/a.png"])))).toEqual([])
    expect(generatedImagePaths(...completed(envelope(true, [])))).toEqual([])
    expect(generatedImagePaths(...completed(envelope(true, ["/tmp/a.png"]), "ling_render"))).toEqual([])
    expect(generatedImagePaths("ling_image", { status: "running", input: {}, time: { start: 1 } })).toEqual([])
  })
})

describe("isShownInPlace", () => {
  const running = (input: ToolInput): ToolState => ({ status: "running", input, time: { start: 1 } })

  test("hoists a waiting page even when a harness stringified its awaitAnswer", () => {
    const waiting = { action: "render.page", parameters: { html: "<p>a</p>", title: "Pick", awaitAnswer: "true" } }
    expect(isShownInPlace("ling_render", running(waiting))).toBe(true)
    expect(isShownInPlace("ling_render", { status: "error", input: waiting, error: "aborted", time: { start: 1, end: 2 } })).toBe(true)
    const notWaiting = { action: "render.page", parameters: { html: "<p>a</p>", title: "Pick", awaitAnswer: "false" } }
    expect(isShownInPlace("ling_render", running(notWaiting))).toBe(false)
    expect(isShownInPlace("ling_render", running({ ...notWaiting, parameters: { ...notWaiting.parameters, awaitAnswer: "yes" } }))).toBe(false)
  })
})

describe("lingToolCall", () => {
  test("reads a stringified awaitAnswer the way the plugin normalizes it", () => {
    expect(lingToolCall("ling_render", { action: "render.page", awaitAnswer: "true" })?.awaitsAnswer).toBe(true)
    expect(lingToolCall("ling_render", { action: "render.page", parameters: { awaitAnswer: "true" } })?.awaitsAnswer).toBe(true)
    expect(lingToolCall("ling_render", { action: "render.page", awaitAnswer: "false" })?.awaitsAnswer).toBe(false)
    expect(lingToolCall("ling_render", { action: "render.page", awaitAnswer: "yes" })?.awaitsAnswer).toBe(false)
    expect(lingToolCall("ling_render", { action: "render.page", awaitAnswer: "true" })?.action).toBe("render.page")
    // An explicit parameters object wins on a conflict, as it does in the plugin.
    expect(lingToolCall("ling_render", { action: "render.page", awaitAnswer: "true", parameters: { awaitAnswer: "false" } })?.awaitsAnswer).toBe(false)
  })
})

describe("executeNamespace", () => {
  const calls = (...tools: string[]) => ({ toolCalls: tools.map((tool) => ({ tool, status: "completed" })) })

  test("is the one namespace every call went to", () => {
    expect(executeNamespace(calls("opencode.worktree_list", "opencode_session_rename"))).toBe("opencode")
    expect(executeNamespace(calls("linear.list_issues", "linear.get_workspace"))).toBe("linear")
    expect(executeNamespace(calls("ling_web", "ling_web"))).toBe("ling_web")
  })

  test("is nothing for mixed namespaces, bare names, or no calls", () => {
    expect(executeNamespace(calls("linear.list_issues", "opencode.models"))).toBeUndefined()
    expect(executeNamespace(calls("ling_web", "ling_memory"))).toBeUndefined()
    expect(executeNamespace(calls("custom_tool"))).toBeUndefined()
    expect(executeNamespace({})).toBeUndefined()
  })
})

describe("soleNamedCall", () => {
  test("is the one Ling call of a script, and nothing for any other script", () => {
    const call = (tool: string) => ({ tool, status: "completed", input: { action: "memory.save", parameters: { title: "Uses bun" } } })
    expect(soleNamedCall({ toolCalls: [call("ling_memory")] })).toEqual({ tool: "ling_memory", input: { action: "memory.save", parameters: { title: "Uses bun" } }, status: "completed" })
    expect(soleNamedCall({ toolCalls: [{ tool: "ling", status: "completed" }] })).toEqual({ tool: "ling", input: {}, status: "completed" })
    expect(soleNamedCall({ toolCalls: [call("ling_memory"), call("ling_notify")] })).toBeUndefined()
    expect(soleNamedCall({ toolCalls: [call("cloud_dns_record_list")] })).toBeUndefined()
    expect(soleNamedCall({ toolCalls: [] })).toBeUndefined()
    expect(soleNamedCall(undefined)).toBeUndefined()
  })

  test("is the one call to OpenCode's own namespace, in either spelling, with the call's status", () => {
    expect(soleNamedCall({ toolCalls: [{ tool: "opencode.session_rename", status: "completed", input: { title: "Voice models" } }] }))
      .toEqual({ tool: "opencode.session_rename", input: { title: "Voice models" }, status: "completed" })
    expect(soleNamedCall({ toolCalls: [{ tool: "opencode_worktree_create", status: "error", input: { name: "fix" } }] }))
      .toEqual({ tool: "opencode.worktree_create", input: { name: "fix" }, status: "error" })
  })
})

describe("directToolName", () => {
  // Pairs read off OpenCode 2.2.6: the name in `metadata.toolCalls` of a Code
  // Mode script, and the name of the same tool's direct call. The MCP servers
  // were named `example`, `dash-srv`, `under_srv`, `dot.srv` and `space srv`.
  test("is the name a direct call of the same tool has", () => {
    expect(directToolName("example.findings")).toBe("example_findings")
    expect(directToolName("dash-srv.findings")).toBe("dash-srv_findings")
    expect(directToolName("under_srv.findings")).toBe("under_srv_findings")
    expect(directToolName("dot_srv.findings")).toBe("dot_srv_findings")
    expect(directToolName("space_srv.findings")).toBe("space_srv_findings")
  })

  test("joins every level of a nested namespace and leaves a bare name alone", () => {
    expect(directToolName("acme.billing.list_invoices")).toBe("acme_billing_list_invoices")
    expect(directToolName("custom_tool")).toBe("custom_tool")
  })
})

describe("soleDirectCall", () => {
  test("is the one call of a script under its direct name, with the call's arguments", () => {
    expect(soleDirectCall({ toolCalls: [{ tool: "example.findings", status: "completed", input: { scope: "Billing" } }] }))
      .toEqual({ tool: "example_findings", input: { scope: "Billing" }, status: "completed" })
    // A tool an OpenCode plugin adds has no namespace.
    expect(soleDirectCall({ toolCalls: [{ tool: "custom_tool", status: "completed" }] }))
      .toEqual({ tool: "custom_tool", input: {}, status: "completed" })
  })

  test("is nothing when the call did not complete or the script failed after it", () => {
    const call = { tool: "example.findings", input: { scope: "Billing" } }
    expect(soleDirectCall({ toolCalls: [{ ...call, status: "error" }] })).toBeUndefined()
    expect(soleDirectCall({ toolCalls: [{ ...call, status: "running" }] })).toBeUndefined()
    // OpenCode 2.2.7 on a script that threw after its call returned.
    expect(soleDirectCall({ toolCalls: [{ ...call, status: "completed" }], error: true })).toBeUndefined()
  })

  test("is nothing for Code Mode's own search and fetch", () => {
    expect(soleDirectCall({ toolCalls: [{ tool: "fetch", status: "completed", input: { method: "GET", url: "https://example.com" } }] })).toBeUndefined()
    expect(soleDirectCall({ toolCalls: [{ tool: "search", status: "completed", input: { query: "issues" } }] })).toBeUndefined()
    expect(soleDirectCall({ toolCalls: [{ tool: "fetch.get", status: "completed" }] })?.tool).toBe("fetch_get")
  })

  test("is nothing for a name a built-in tool has", () => {
    expect(soleDirectCall({ toolCalls: [{ tool: "shell", status: "completed", input: { command: "ls" } }] })).toBeUndefined()
    expect(soleDirectCall({ toolCalls: [{ tool: "Subagent", status: "completed" }] })).toBeUndefined()
    expect(soleDirectCall({ toolCalls: [{ tool: "acme.shell", status: "completed" }] })?.tool).toBe("acme_shell")
  })

  test("counts arguments that are not an object as none", () => {
    expect(soleDirectCall({ toolCalls: [{ tool: "example.findings", status: "completed", input: ["Billing"] }] })?.input).toEqual({})
    expect(soleDirectCall({ toolCalls: [{ tool: "example.findings", status: "completed", input: "Billing" }] })?.input).toEqual({})
  })

  test("is nothing for a script that made several calls or none", () => {
    const call = { tool: "example.findings", status: "completed" }
    expect(soleDirectCall({ toolCalls: [call, call] })).toBeUndefined()
    expect(soleDirectCall({ toolCalls: [call, { tool: "example.checks", status: "completed" }] })).toBeUndefined()
    expect(soleDirectCall({ toolCalls: [] })).toBeUndefined()
    expect(soleDirectCall({ toolCalls: [{ status: "completed" }] })).toBeUndefined()
    expect(soleDirectCall({})).toBeUndefined()
    expect(soleDirectCall(undefined)).toBeUndefined()
  })
})
