import {
  parseToolResultDisplayPayload,
  respondToCoordinatorToolResultDisplayPayloadSchema,
  taskOutputToolResultDisplayPayloadSchema,
} from "../src/tools/tool-result-metadata.js";
import { describe, expect, it } from "vitest";

describe("tool result display metadata", () => {
  it("accepts the bounded TaskOutput UI projection", () => {
    const display = {
      kind: "task_output",
      retrievalStatus: "not_ready",
      taskStatus: "running",
      output: "partial output",
      truncated: true,
    } as const;

    expect(taskOutputToolResultDisplayPayloadSchema.parse(display)).toEqual(display);
    expect(parseToolResultDisplayPayload(display)).toEqual(display);
  });

  it("rejects oversized or extra TaskOutput display fields", () => {
    expect(
      taskOutputToolResultDisplayPayloadSchema.safeParse({
        kind: "task_output",
        retrievalStatus: "success",
        taskStatus: "x".repeat(65),
      }).success,
    ).toBe(false);
    expect(
      taskOutputToolResultDisplayPayloadSchema.safeParse({
        kind: "task_output",
        retrievalStatus: "success",
        output: "x".repeat(2_001),
      }).success,
    ).toBe(false);
    expect(
      taskOutputToolResultDisplayPayloadSchema.safeParse({
        kind: "task_output",
        retrievalStatus: "success",
        description: "must not cross the UI display boundary",
      }).success,
    ).toBe(false);
  });

  it.each(["success", "failed"] as const)(
    "accepts RespondToCoordinator %s without response content",
    (status) => {
      const display = {
        kind: "respond_to_coordinator",
        status,
      } as const;

      expect(respondToCoordinatorToolResultDisplayPayloadSchema.parse(display)).toEqual(display);
      expect(parseToolResultDisplayPayload(display)).toEqual(display);
    },
  );

  it("rejects RespondToCoordinator delivery details", () => {
    expect(
      respondToCoordinatorToolResultDisplayPayloadSchema.safeParse({
        kind: "respond_to_coordinator",
        status: "success",
        responseId: "response-1",
      }).success,
    ).toBe(false);
  });

  it("accepts bounded authoritative CUA target-app display metadata", () => {
    const display = {
      kind: "cua",
      schemaVersion: 1,
      toolName: "key",
      status: "success",
      targetApp: {
        schemaVersion: 1,
        displayName: "Calculator",
        iconLocators: [{ kind: "darwin-bundle-id", value: "com.apple.calculator" }],
      },
    } as const;

    expect(parseToolResultDisplayPayload(display)).toEqual(display);
    expect(
      parseToolResultDisplayPayload({
        ...display,
        targetApp: {
          ...display.targetApp,
          iconLocators: [{ kind: "unsupported", value: "forged" }],
        },
      }),
    ).toBeUndefined();
  });

  it("accepts strict request_access permission status and rejects unknown fields", () => {
    const display = {
      kind: "cua",
      schemaVersion: 1,
      toolName: "request_access",
      status: "success",
      permissionStatus: {
        schemaVersion: 1,
        platform: "darwin",
        grantOwner: "dev.ling.cua-helper.dev",
        accessibility: "denied",
        screenRecording: "unknown",
      },
    } as const;

    expect(parseToolResultDisplayPayload(display)).toEqual(display);
    expect(
      parseToolResultDisplayPayload({
        ...display,
        permissionStatus: { ...display.permissionStatus, promptUser: true },
      }),
    ).toBeUndefined();
  });
});
