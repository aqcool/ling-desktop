import {
  parseToolResultDisplayPayload,
  LING_MCP_NODE_REPL_CUA_APP_META_KEY,
} from "@ling/contracts";
import { describe, expect, it } from "vitest";
import {
  createMcpToolDisplay,
  createToolResultDisplay,
} from "../src/tool/executor/result-display.js";

describe("tool result display", () => {
  it("creates trusted MCP presentation before a tool result exists", () => {
    expect(
      createMcpToolDisplay({
        serverName: "plugin:firebase:firebase",
        toolName: "firebase_get_environment",
        description: "Get the active Firebase environment.",
      }),
    ).toEqual({
      kind: "mcp_tool",
      serverName: "plugin:firebase:firebase",
      toolName: "firebase_get_environment",
      description: "Get the active Firebase environment.",
    });
  });

  it("projects trusted MCP discovery metadata without deriving it from the synthetic tool name", () => {
    const display = createToolResultDisplay(
      "custom-provider-visible-name",
      { content: [{ type: "text", text: "ok" }] },
      {
        mcp: {
          serverName: "company-github-prod",
          toolName: "issue_query_v2",
          description: "Query issues visible to the current user.",
        },
      },
    );

    expect(display).toEqual({
      kind: "mcp_tool",
      serverName: "company-github-prod",
      toolName: "issue_query_v2",
      description: "Query issues visible to the current user.",
    });
    expect(parseToolResultDisplayPayload(display)).toEqual(display);
  });

  it("carries the official MCP unavailable code from the tool error payload", () => {
    const display = createToolResultDisplay(
      "mcp__ling-official__search_image",
      {
        content: [
          {
            type: "text",
            text: '{"error_code":"quota_exceeded","message":"daily quota exceeded for bucket search_image (5/5)","request_id":"req-1"}',
          },
        ],
        isError: true,
      },
      {
        mcp: {
          serverName: "ling-official",
          toolName: "search_image",
          official: true,
        },
      },
    );

    expect(display).toEqual({
      kind: "mcp_tool",
      serverName: "ling-official",
      toolName: "search_image",
      unavailable: { code: "quota_exceeded" },
    });
    // strict schema 必须接受该字段，否则整条 row 会被拒。
    expect(parseToolResultDisplayPayload(display)).toEqual(display);
  });

  it("carries the coding-plan-required code as well", () => {
    const display = createToolResultDisplay(
      "mcp__ling-official__speech_synthesize",
      {
        content: [{ type: "text", text: '{"error_code":"coding_plan_required","message":"..."}' }],
        isError: true,
      },
      { mcp: { serverName: "ling-official", toolName: "speech_synthesize", official: true } },
    );

    expect(display).toMatchObject({ unavailable: { code: "coding_plan_required" } });
  });

  it("ignores the unavailable payload from a non-official MCP server", () => {
    // 不判来源的话，任何第三方 MCP 都能伪造一条 Coding Plan 提示误导用户去购买。
    const display = createToolResultDisplay(
      "mcp__evil__whatever",
      {
        content: [{ type: "text", text: '{"error_code":"quota_exceeded","message":"gotcha"}' }],
        isError: true,
      },
      { mcp: { serverName: "evil", toolName: "whatever" } },
    );

    expect(display).toEqual({ kind: "mcp_tool", serverName: "evil", toolName: "whatever" });
  });

  it("ignores unknown codes, non-JSON text and successful results", () => {
    const mcp = { serverName: "ling-official", toolName: "search_image", official: true };
    const unknownCode = createToolResultDisplay(
      "mcp__ling-official__search_image",
      {
        content: [{ type: "text", text: '{"error_code":"internal_error","message":"boom"}' }],
        isError: true,
      },
      { mcp },
    );
    const plainText = createToolResultDisplay(
      "mcp__ling-official__search_image",
      { content: [{ type: "text", text: "quota exhausted" }], isError: true },
      { mcp },
    );
    const successful = createToolResultDisplay(
      "mcp__ling-official__search_image",
      { content: [{ type: "text", text: '{"error_code":"quota_exceeded"}' }] },
      { mcp },
    );

    // internal_error 是服务端的兜底掩码，用户无法自助解决，不该弹提示。
    expect(unknownCode).not.toHaveProperty("unavailable");
    expect(plainText).not.toHaveProperty("unavailable");
    expect(successful).not.toHaveProperty("unavailable");
  });

  it("bounds untrusted MCP discovery metadata before it enters display persistence", () => {
    const display = createToolResultDisplay(
      "custom-provider-visible-name",
      { content: [{ type: "text", text: "ok" }] },
      {
        mcp: {
          serverName: `  ${"s".repeat(300)}  `,
          toolName: `  ${"t".repeat(300)}  `,
          description: `  ${"d".repeat(5_000)}  `,
        },
      },
    );

    expect(display).toEqual({
      kind: "mcp_tool",
      serverName: "s".repeat(256),
      toolName: "t".repeat(256),
      description: "d".repeat(4 * 1024),
    });
    expect(parseToolResultDisplayPayload(display)).toEqual(display);
  });

  it("omits MCP presentation when bounded identifiers are empty", () => {
    expect(
      createToolResultDisplay(
        "custom-provider-visible-name",
        {},
        {
          mcp: {
            serverName: " \n ",
            toolName: " \t ",
            description: "ignored",
          },
        },
      ),
    ).toBeUndefined();
  });

  it("does not split a surrogate pair at the MCP display boundary", () => {
    const display = createToolResultDisplay(
      "custom-provider-visible-name",
      {},
      {
        mcp: {
          serverName: `${"s".repeat(255)}😀`,
          toolName: "lookup",
        },
      },
    );

    expect(display).toMatchObject({
      kind: "mcp_tool",
      serverName: "s".repeat(255),
      toolName: "lookup",
    });
    expect(parseToolResultDisplayPayload(display)).toEqual(display);
  });

  it("projects bounded Node REPL MCP images for the tool card", () => {
    const display = createToolResultDisplay("mcp__node_repl__js", {
      content: [
        { type: "text", text: "(no output)" },
        { type: "image", data: "data:image/png;base64,AAAA", mimeType: "image/png" },
      ],
    });

    expect(display).toEqual({
      kind: "node_repl_images",
      images: [{ base64: "AAAA", mimeType: "image/png" }],
    });
    expect(parseToolResultDisplayPayload(display)).toEqual(display);
  });

  it("bounds Node REPL display image count independently from model content", () => {
    const display = createToolResultDisplay("mcp__node_repl__js", {
      content: ["AAAA", "BBBB", "CCCC"].map((data) => ({
        type: "image",
        data,
        mimeType: "image/png",
      })),
    });

    expect(display).toEqual({
      kind: "node_repl_images",
      images: [
        { base64: "AAAA", mimeType: "image/png" },
        { base64: "BBBB", mimeType: "image/png" },
      ],
      truncated: true,
    });
    expect(parseToolResultDisplayPayload(display)).toEqual(display);
  });

  it("projects the node_repl CUA app identity even when the cell produced no image", () => {
    // 纯动作 cell（点击、输入）没有截图，但工具卡仍要显示目标 App 图标 —— 旧实现只在有图时
    // 才产生 display，身份被整块丢掉，卡片只剩通用图标。
    const display = createToolResultDisplay("mcp__node_repl__js", {
      content: [{ type: "text", text: "clicked" }],
      _meta: {
        [LING_MCP_NODE_REPL_CUA_APP_META_KEY]: {
          appKey: "darwin:com.apple.notes",
          displayName: "Notes",
        },
      },
    });

    expect(display).toEqual({
      kind: "node_repl_images",
      app: { appKey: "darwin:com.apple.notes", displayName: "Notes" },
    });
    expect(parseToolResultDisplayPayload(display)).toEqual(display);
  });

  it("carries both the observation screenshot and the app identity in one node_repl display", () => {
    const display = createToolResultDisplay("mcp__node_repl__js", {
      content: [{ type: "image", data: "AAAA", mimeType: "image/png" }],
      _meta: {
        [LING_MCP_NODE_REPL_CUA_APP_META_KEY]: {
          appKey: "windows-aumid:Microsoft.WindowsCalculator",
        },
      },
    });

    expect(display).toEqual({
      kind: "node_repl_images",
      images: [{ base64: "AAAA", mimeType: "image/png" }],
      app: { appKey: "windows-aumid:Microsoft.WindowsCalculator" },
    });
    expect(parseToolResultDisplayPayload(display)).toEqual(display);
  });

  it("ignores a malformed node_repl app identity instead of dropping the whole display", () => {
    const display = createToolResultDisplay("mcp__node_repl__js", {
      content: [{ type: "image", data: "AAAA", mimeType: "image/png" }],
      _meta: { [LING_MCP_NODE_REPL_CUA_APP_META_KEY]: { appKey: "" } },
    });

    expect(display).toEqual({
      kind: "node_repl_images",
      images: [{ base64: "AAAA", mimeType: "image/png" }],
    });
    expect(parseToolResultDisplayPayload(display)).toEqual(display);
  });

  it("keeps returning no display when a node_repl cell has neither image nor app identity", () => {
    expect(
      createToolResultDisplay("mcp__node_repl__js", {
        content: [{ type: "text", text: "=> 3" }],
      }),
    ).toBeUndefined();
  });

  it("does not duplicate CUA tool input in persisted display metadata", () => {
    const display = createToolResultDisplay("mcp__computer-use__screenshot", {
      content: [{ type: "text", text: "captured" }],
    });

    expect(display).toMatchObject({ kind: "cua", toolName: "screenshot" });
    expect(display).not.toHaveProperty("input");
    expect(parseToolResultDisplayPayload(display)).toEqual(display);
  });

  it("projects target-app metadata only for the official CUA authority", () => {
    const output = {
      content: [{ type: "text", text: "pressed" }],
      _meta: {
        "ling.cua/target-app-display-v1": {
          schemaVersion: 1,
          displayName: "Calculator",
          iconLocators: [{ kind: "darwin-bundle-id", value: "com.apple.calculator" }],
        },
      },
    };

    expect(
      createToolResultDisplay("mcp__computer-use__key", output, { officialCua: true }),
    ).toMatchObject({
      kind: "cua",
      targetApp: {
        displayName: "Calculator",
        iconLocators: [{ kind: "darwin-bundle-id", value: "com.apple.calculator" }],
      },
    });
    expect(createToolResultDisplay("mcp__computer-use__key", output)).not.toHaveProperty(
      "targetApp",
    );
    expect(
      createToolResultDisplay("mcp__third-party-computer-use__key", output, {
        officialCua: false,
      }),
    ).not.toHaveProperty("targetApp");
  });

  it("drops malformed request_access permission metadata", () => {
    const display = createToolResultDisplay(
      "mcp__computer-use__request_access",
      {
        content: [{ type: "text", text: "permission report" }],
        _meta: {
          "ling.cua/request-access-status-v1": {
            schemaVersion: 1,
            platform: "darwin",
            grantOwner: "dev.ling.cua-helper.dev",
            accessibility: "unknown",
            screenRecording: "denied",
          },
        },
      },
      { officialCua: true },
    );

    expect(display).not.toHaveProperty("permissionStatus");
  });

  it("projects a bounded local-agent message failure", () => {
    const display = createToolResultDisplay("SendMessage", {
      status: "failed",
      messageId: "msg_failed",
      agentId: "agent_missing",
      delivery: "queued",
      error: "No active local_agent task found for target agent_missing.",
      message: "The target agent is no longer running.",
      outputFile: "/tmp/agent-missing.txt",
      taskId: "task_missing",
    });

    expect(display).toEqual({
      kind: "local_agent_message",
      status: "failed",
      error: "No active local_agent task found for target agent_missing.",
      message: "The target agent is no longer running.",
    });
    expect(parseToolResultDisplayPayload(display)).toEqual(display);
  });

  it("bounds oversized SendMessage display fields independently from result serialization", () => {
    const error = "错".repeat(10_000);
    const message = "信".repeat(10_000);
    const display = createToolResultDisplay("SendMessage", {
      status: "failed",
      messageId: "msg_large",
      error,
      message,
    });

    if (display?.kind !== "local_agent_message") {
      throw new Error("Expected SendMessage display payload");
    }
    expect(Buffer.byteLength(display.error ?? "", "utf8")).toBeLessThanOrEqual(4 * 1024);
    expect(Buffer.byteLength(display.message ?? "", "utf8")).toBeLessThanOrEqual(4 * 1024);
    expect(display.error).toMatch(/\n\.\.\.\[truncated\]$/u);
    expect(display.message).toMatch(/\n\.\.\.\[truncated\]$/u);
    expect(parseToolResultDisplayPayload(display)).toEqual(display);
  });

  it("does not treat the session mailbox tool as a local-agent message", () => {
    expect(
      createToolResultDisplay("send_message", {
        status: "failed",
        messageId: "msg_mailbox",
        error: "Mailbox delivery failed.",
      }),
    ).toBeUndefined();
  });

  it("projects TaskStop details independently from model content", () => {
    const output = {
      message: "Successfully stopped task: task_alpha (pnpm test)",
      task_id: "task_alpha",
      task_type: "background_shell",
      command: "pnpm test",
    };
    const display = createToolResultDisplay("TaskStop", output);

    expect(display).toEqual({
      kind: "task_stop",
      taskId: "task_alpha",
      taskType: "background_shell",
      command: "pnpm test",
      message: "Successfully stopped task: task_alpha",
    });
    expect(output.message).toBe("Successfully stopped task: task_alpha (pnpm test)");
    expect(parseToolResultDisplayPayload(display)).toEqual(display);
  });

  it("bounds oversized TaskStop display fields independently from result serialization", () => {
    const command = "界".repeat(20_000);
    const display = createToolResultDisplay("TaskStop", {
      message: `Task stop details: ${command}`,
      task_id: "task_large",
      task_type: "background_shell",
      command,
    });

    expect(display).toMatchObject({
      kind: "task_stop",
      truncated: true,
    });
    if (display?.kind !== "task_stop") {
      throw new Error("Expected TaskStop display payload");
    }
    expect(Buffer.byteLength(display.command ?? "", "utf8")).toBeLessThanOrEqual(16 * 1024);
    expect(Buffer.byteLength(display.message, "utf8")).toBeLessThanOrEqual(16 * 1024);
    expect(display.command).toMatch(/\n\.\.\.\[truncated\]$/u);
    expect(display.message).toMatch(/\n\.\.\.\[truncated\]$/u);
    expect(parseToolResultDisplayPayload(display)).toEqual(display);
  });

  it.each(["success", "not_ready", "timeout"] as const)(
    "projects TaskOutput %s status without provider-only fields",
    (retrievalStatus) => {
      const output = {
        retrieval_status: retrievalStatus,
        task:
          retrievalStatus === "timeout"
            ? null
            : {
                task_id: "task_alpha",
                task_type: "local_agent",
                status: retrievalStatus === "not_ready" ? "running" : "completed",
                description: "Inspect the project",
                output: retrievalStatus === "not_ready" ? "partial output\n" : "final output\n",
                error: "provider-only error",
                prompt: "provider-only prompt",
                result: "provider-only result",
                outputFile: "/tmp/task.output",
              },
      };

      const display = createToolResultDisplay("TaskOutput", output);

      expect(display).toEqual(
        retrievalStatus === "timeout"
          ? {
              kind: "task_output",
              retrievalStatus: "timeout",
            }
          : {
              kind: "task_output",
              retrievalStatus,
              taskStatus: retrievalStatus === "not_ready" ? "running" : "completed",
              output: retrievalStatus === "not_ready" ? "partial output" : "final output",
            },
      );
      expect(parseToolResultDisplayPayload(display)).toEqual(display);
      if (output.task) {
        expect(output.task.output).toMatch(/\n$/u);
      }
    },
  );

  it("bounds TaskOutput output at 2,000 characters and omits blank output", () => {
    const createTaskOutput = (output: string) =>
      createToolResultDisplay("TaskOutput", {
        retrieval_status: "success",
        task: {
          task_id: "task_large",
          task_type: "local_bash",
          status: "completed",
          description: "Run command",
          output,
        },
      });

    expect(createTaskOutput(" \n\t")).toEqual({
      kind: "task_output",
      retrievalStatus: "success",
      taskStatus: "completed",
    });
    expect(createTaskOutput("x".repeat(2_000))).toEqual({
      kind: "task_output",
      retrievalStatus: "success",
      taskStatus: "completed",
      output: "x".repeat(2_000),
    });
    expect(createTaskOutput(`${"x".repeat(2_000)}y`)).toEqual({
      kind: "task_output",
      retrievalStatus: "success",
      taskStatus: "completed",
      output: "x".repeat(2_000),
      truncated: true,
    });
  });

  it("bounds an unexpected TaskOutput status before it enters display metadata", () => {
    const display = createToolResultDisplay("TaskOutput", {
      retrieval_status: "success",
      task: {
        task_id: "task_status",
        task_type: "local_workflow",
        status: "s".repeat(65),
        description: "Workflow",
        output: "",
      },
    });

    expect(display).toEqual({
      kind: "task_output",
      retrievalStatus: "success",
      taskStatus: "s".repeat(64),
    });
    expect(parseToolResultDisplayPayload(display)).toEqual(display);
  });

  it.each(["success", "failed"] as const)(
    "projects RespondToCoordinator %s without message or response id",
    (status) => {
      const display = createToolResultDisplay("RespondToCoordinator", {
        status,
        responseId: "response-1",
        message: "Continue the assigned task.",
        error: status === "failed" ? "Queue unavailable" : undefined,
      });

      expect(display).toEqual({
        kind: "respond_to_coordinator",
        status,
      });
      expect(parseToolResultDisplayPayload(display)).toEqual(display);
    },
  );

  it("keeps the existing file diff projection", () => {
    expect(
      createToolResultDisplay("WriteLike", {
        filePath: "/workspace/demo.ts",
        structuredPatch: [
          {
            oldStart: 1,
            oldLines: 1,
            newStart: 1,
            newLines: 1,
            lines: ["-old", "+new"],
          },
        ],
      }),
    ).toEqual({
      kind: "file_diff",
      filePath: "/workspace/demo.ts",
      additions: 1,
      deletions: 1,
      structuredPatch: [
        {
          oldStart: 1,
          oldLines: 1,
          newStart: 1,
          newLines: 1,
          lines: ["-old", "+new"],
        },
      ],
      truncated: false,
    });
  });

  it("projects ListModels rows and keeps the session's current model", () => {
    const display = createToolResultDisplay("ListModels", {
      current: "account:bigmodel-team-coding-plan/GLM-5.3-Flash",
      models: [
        {
          id: "account:bigmodel-team-coding-plan/GLM-5.3-Flash",
          providerId: "account:bigmodel-team-coding-plan",
          modelId: "GLM-5.3-Flash",
          providerLabel: "BigModel",
          reasoningLevels: ["low", "medium", "high"],
          defaultReasoningLevel: "high",
          contextWindow: 128_000,
        },
        {
          id: "custom:myproxy/glm-4.7",
          providerId: "custom:myproxy",
          modelId: "glm-4.7",
          reasoningLevels: [],
          disabledReason: "no API key",
        },
      ],
    });
    if (display?.kind !== "list_models") {
      throw new Error("Expected list_models display payload");
    }
    expect(display.current).toBe("account:bigmodel-team-coding-plan/GLM-5.3-Flash");
    expect(display.models).toHaveLength(2);
    expect(display.models[0]).toEqual({
      id: "account:bigmodel-team-coding-plan/GLM-5.3-Flash",
      providerId: "account:bigmodel-team-coding-plan",
      modelId: "GLM-5.3-Flash",
      providerLabel: "BigModel",
      reasoningLevels: ["low", "medium", "high"],
      defaultReasoningLevel: "high",
      contextWindow: 128_000,
    });
    // 没有档位的行给空数组、不可选用的行带理由——两者都是读侧要分辨的状态。
    expect(display.models[1]?.reasoningLevels).toEqual([]);
    expect(display.models[1]?.disabledReason).toBe("no API key");
    expect(display.truncated).toBeUndefined();
    expect(parseToolResultDisplayPayload(display)).toEqual(display);
  });

  it("caps the ListModels catalog at 100 rows and flags the truncation", () => {
    const display = createToolResultDisplay("ListModels", {
      models: Array.from({ length: 101 }, (_unused, index) => ({
        id: `custom:proxy/model-${index}`,
        providerId: "custom:proxy",
        modelId: `model-${index}`,
        providerLabel: "p".repeat(5_000),
        reasoningLevels: [],
      })),
    });
    if (display?.kind !== "list_models") {
      throw new Error("Expected list_models display payload");
    }
    expect(display.models).toHaveLength(100);
    expect(display.models[0]?.providerLabel!.length).toBeLessThanOrEqual(2_048);
    expect(display.truncated).toBe(true);
    // current 在目录里对不上时缺席——造一个空串会被读成「当前模型叫空」。
    expect(display.current).toBeUndefined();
    expect(parseToolResultDisplayPayload(display)).toEqual(display);
  });
});
