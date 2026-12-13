import { describe, expect, it } from "vitest";
import {
  CoreErrorType,
  createProjectId,
  createSessionId,
  type SessionInfo,
  type WorkspaceId,
} from "@ling/contracts";
import {
  REMOTE_SESSION_PATH_CORRUPTION_REASON,
  assertRemoteSessionPaths,
} from "../src/runtime/methods/resume.js";

function createSession(overrides: Partial<SessionInfo> = {}): SessionInfo {
  return {
    id: createSessionId("remote-path"),
    projectID: createProjectId("remote-path"),
    workspaceID: "remote:wsl:Debian:dev:/home/dev/project" as WorkspaceId,
    taskType: "interactive",
    slug: "remote-path",
    directory: "/home/dev/project",
    path: "/home/dev/project",
    title: "Remote path",
    version: "0.1.0",
    time: { created: 1, updated: 1 },
    ...overrides,
  };
}

describe("assertRemoteSessionPaths", () => {
  const identity = createSession().workspaceID!;
  it.each([
    { directory: identity },
    { path: identity },
    { directory: "/home/dev/project/" + identity },
    { path: "/other/" + identity },
    { workspaceID: "remote:malformed" as WorkspaceId },
  ])("拒绝非法身份或混入身份的路径 %o，不改写记录", (override) => {
    const session = Object.freeze(createSession(override));
    expect(() => assertRemoteSessionPaths(session)).toThrow(
      expect.objectContaining({
        type: CoreErrorType.SessionCorrupted,
        context: expect.objectContaining({ reason: REMOTE_SESSION_PATH_CORRUPTION_REASON }),
      }),
    );
  });
  it.each([
    {},
    { workspaceID: undefined },
    { directory: "/worktrees/branch", path: "/worktrees/branch/src" },
  ])("允许独立的工作树和本地路径 %o", (override) => {
    expect(() => assertRemoteSessionPaths(createSession(override))).not.toThrow();
  });
});
