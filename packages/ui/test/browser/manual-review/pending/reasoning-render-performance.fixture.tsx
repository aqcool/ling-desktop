import { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import type { ConversationRow } from "@ling/shared/ling-protocol-v4";
import { LingIntlProvider } from "@/i18n/IntlProvider.js";
import { TooltipProvider } from "@/components/ui/tooltip.js";
import { DEFAULT_CODE_PREVIEW_SETTINGS } from "@/lib/codePreviewSettings.js";
import { ConversationTimeline } from "@/conversation/ConversationTimeline.js";
import "@/styles.css";

const query = new URLSearchParams(location.search);
const theme = query.get("theme") === "dark" ? "dark" : "light";
const mobile = query.get("mobile") === "true";
document.documentElement.className = `${theme} theme-zai-${theme}`;
const timeline = query.has("timeline");
const prompt = mobile ? "How does Pi restore a session?" : "Pi 是怎么恢复上次会话的？";
const thought = mobile
  ? "I’ll compare the session notes with the Pi SDK documentation."
  : "我会先对照项目笔记和 Pi SDK 文档，确认会话文件里保存了什么。";
const appended = mobile
  ? " Then I’ll check which branch is restored."
  : "再检查会话分叉后，重新打开时会回到哪条分支。";
const startedAt = Date.now();
const count = Number(query.get("groups") ?? 40);
let nextRowId = 1;
const base = () => {
  const rowId = nextRowId++;
  return {
    rowId,
    turnId: "perf-turn",
    createdAt: timeline ? startedAt : rowId,
    createdAtSeq: rowId,
  };
};
const initial: ConversationRow[] = [
  {
    ...base(),
    kind: "turnHeader",
    origin: timeline ? "userInput" : "backgroundResult",
    state: "running",
    startedAt: timeline ? startedAt : 1,
  },
  ...(timeline
    ? [{ ...base(), kind: "userInput", origin: "realUser", text: prompt, attachments: [] } as const]
    : []),
  ...Array.from({ length: count }, (_, index): ConversationRow[] => [
    ...Array.from({ length: index === 0 ? 120 : 3 }, (_, child): ConversationRow => {
      const input = {
        file_path: `/workspace/group-${index}/file-${child}.ts`,
        content: "export const value = 1;",
      };
      return {
        ...base(),
        kind: "toolCall",
        toolCallId: `perf-${index}-${child}`,
        toolName: "Write",
        status: "success",
        input,
        inputText: JSON.stringify(input),
      };
    }),
    {
      ...base(),
      kind: "reasoning",
      state: "complete",
      text: `E2E_XSG04_THOUGHT_${index}\n${"思考详情保持完整。 Thinking detail stays intact. ".repeat(80)}`,
    },
    {
      ...base(),
      kind: "toolCall",
      toolCallId: `boundary-${index}`,
      toolName: "FixtureTool",
      status: "success",
      input: { query: "boundary" },
      inputText: '{"query":"boundary"}',
    },
  ]).flat(),
  { ...base(), kind: "reasoning", state: "streaming", text: timeline ? thought : "E2E_XSG04_LIVE" },
];
function Fixture() {
  const [rows, setRows] = useState(initial);
  const [tick, setTick] = useState(0);
  const context = useMemo(
    () => ({
      codePreviewSettings: DEFAULT_CODE_PREVIEW_SETTINGS,
      sessionId: "perf-session",
      theme,
      workspacePath: "/workspace",
      messageStreamShowReasoning: true,
    }),
    [],
  );
  // 只推进确定性输入；渲染、分组、测量和折叠均执行真实产品组件。
  Object.assign(window, {
    __reasoningPerf: {
      lookup: () => {
        const search = {
          ...base(),
          kind: "toolCall",
          toolName: "web_search",
          toolCallId: "lookup",
          status: "running",
          inputText: '{"query":"Pi SDK session persistence"}',
        } as const;
        setRows((rows) => [
          ...rows.map((r) =>
            r.kind === "reasoning" ? { ...r, state: "complete" as const, durationMs: 1400 } : r,
          ),
          search,
        ]);
      },
      read: () => {
        const read = {
          ...base(),
          kind: "toolCall",
          toolName: "read",
          toolCallId: "read",
          status: "running",
          inputText: '{"path":"notes.md"}',
        } as const;
        setRows((rows) => [...rows, read]);
      },
      finish: (interrupted = false) => {
        const output = {
          text: JSON.stringify({
            results: [
              { url: "https://example.org/one", title: "Example" },
              { url: "https://example.org/one" },
              { url: "javascript:alert(1)" },
              { url: "https://secret@example.org/" },
            ],
          }),
        };
        const answer = {
          ...base(),
          kind: "assistantText",
          state: "complete",
          text: mobile
            ? "Pi restores the messages on the active branch."
            : "Pi 会沿当前分支恢复会话消息。",
        } as const;
        setRows((rows) => [
          ...rows.map((r): ConversationRow => {
            if (r.kind === "turnHeader")
              return {
                ...r,
                state: interrupted ? "completedInterrupted" : "completedSuccess",
                endedAt: startedAt + 3500,
              };
            if (r.kind === "reasoning" && r.state === "streaming")
              return { ...r, state: "interrupted", durationMs: 1400 };
            if (r.kind === "toolCall")
              return {
                ...r,
                status: interrupted ? "cancelled" : "success",
                endedAt: startedAt + 3500,
                output,
              };
            return r;
          }),
          ...(interrupted ? [] : [answer]),
        ]);
      },
      revise: () =>
        setRows((current) =>
          current.map((row) =>
            row.kind === "toolCall" && row.toolCallId === "perf-0-1"
              ? {
                  ...row,
                  toolName: "Bash",
                  input: { command: "echo E2E_XSG04_UPDATED" },
                  inputText: '{"command":"echo E2E_XSG04_UPDATED"}',
                }
              : row,
          ),
        ),
      step: () => {
        setRows((current) =>
          current.map((row, index) =>
            index === current.length - 1 && row.kind === "reasoning"
              ? { ...row, text: row.text + (timeline ? appended : " next") }
              : row,
          ),
        );
        setTick((value) => value + 1);
      },
    },
  });
  return (
    <TooltipProvider>
      <LingIntlProvider initialLocale={mobile ? "en-US" : "zh-CN"}>
        <div className="flex h-dvh flex-col bg-background text-foreground">
          {!timeline && <output data-testid="tick">{tick}</output>}
          <ConversationTimeline
            rows={rows}
            totalCount={rows.length}
            sessionPhase={
              rows[0]?.kind === "turnHeader" && rows[0].state === "running"
                ? "running"
                : "completedSuccess"
            }
            sessionKey="perf-session"
            scrollMemoryKey="perf-session"
            compactForRemoteControl={mobile}
            rowContext={context}
          />
        </div>
      </LingIntlProvider>
    </TooltipProvider>
  );
}
createRoot(document.getElementById("root")!).render(<Fixture />);
