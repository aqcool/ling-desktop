import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { buildServerRemoteWorkspaceIdentity } from "@ling/shared";
import { describe, expect, it } from "vitest";
import type {
  ForkCommitBundle,
  ForkFromSourceInput,
  MessageWithParts,
  SessionInfo,
} from "@ling/contracts";
import { createSqliteSessionStore } from "../src/storage/session-store/sqlite-session-store.js";

const parentId = "source-parent" as never;
const childId = "source-child" as never;
const largeText = "large body ".repeat(100_000);

function bundle(parent: SessionInfo, messages: MessageWithParts[]): ForkCommitBundle {
  const copied = messages.map((message, index) => ({
    info: {
      ...message.info,
      id: `copied-${index}` as never,
      sessionID: childId,
      visibility: "model-only" as const,
      metadata: {
        ...message.info.metadata,
        forkOrigin: { sessionId: parentId, messageId: message.info.id },
      },
    },
    parts: message.parts.map((part, partIndex) => ({
      ...part,
      id: `copied-${index}-${partIndex}` as never,
      sessionID: childId,
      messageID: `copied-${index}` as never,
      ...(part.type === "tool"
        ? {
            callID: "copied-call",
            state:
              part.state.status === "completed"
                ? {
                    ...part.state,
                    attachments: part.state.attachments?.map((attachment, attachmentIndex) => ({
                      ...attachment,
                      id: `attachment-${index}-${attachmentIndex}` as never,
                      sessionID: childId,
                      messageID: `copied-${index}` as never,
                    })),
                  }
                : part.state,
          }
        : {}),
    })),
  }));
  return {
    child: { ...parent, id: childId, parentID: parentId, taskType: "selection_side_chat" },
    messages: copied,
    entries: [],
    copySources: {
      messages: Object.fromEntries(
        messages.map((message, index) => [copied[index]!.info.id, message.info.id]),
      ),
      parts: Object.fromEntries(
        messages.flatMap((message, index) =>
          message.parts.map((part, partIndex) => [copied[index]!.parts[partIndex]!.id, part.id]),
        ),
      ),
    },
    commandFact: {
      parentSessionId: parentId,
      sourceCommandId: "source-command",
      ack: {
        commandId: "source-command",
        status: "accepted",
        revisionAtDecision: 1,
        result: { type: "createSelectionSideSession", sessionId: childId },
      },
      metadata: {},
    },
  };
}

async function fixture(
  fault?:
    | "afterChild"
    | "afterMessages"
    | "afterGoal"
    | "afterEntries"
    | "afterInput"
    | "afterCommandFact"
    | "beforeCommit",
) {
  const directory = await mkdtemp(join(tmpdir(), "fork-source-"));
  const dbPath = join(directory, "sessions.sqlite");
  const store = await createSqliteSessionStore({ dbPath, forkCommitFaultAt: fault });
  await store.createSession({
    id: parentId,
    projectID: "project" as never,
    slug: "parent",
    workspaceID: buildServerRemoteWorkspaceIdentity({
      serverId: "fixture",
      workspacePath: directory,
    }),
    directory,
    title: "parent",
    version: "test",
  });
  await store.saveMessage({
    id: "original-message" as never,
    sessionID: parentId,
    role: "user",
    agent: "build",
    time: { created: 1 },
    tools: {},
    modelSelection: { providerId: "provider" as never, modelId: "model" as never },
  });
  await store.savePart({
    id: "original-text" as never,
    sessionID: parentId,
    messageID: "original-message" as never,
    type: "text",
    text: largeText,
    metadata: { nested: [null, { v: 1 }], nullValue: null },
  });
  await store.savePart({
    id: "original-tool" as never,
    sessionID: parentId,
    messageID: "original-message" as never,
    type: "tool",
    callID: "original-call",
    tool: "Read",
    state: {
      status: "completed",
      input: { payload: largeText, nullable: null },
      output: largeText,
      title: "Read",
      metadata: {},
      attachments: [
        {
          id: "original-attachment",
          sessionID: parentId,
          messageID: "original-message",
          type: "file",
          mime: "image/png",
          url: largeText,
        },
      ],
      time: { start: 1, end: 2 },
    },
  } as never);
  return {
    store,
    dbPath,
    async close() {
      store.close();
      await rm(directory, { recursive: true, force: true });
    },
  };
}

describe("remote Pi fork from source", () => {
  it("leaves the child independent after a parent edit", async () => {
    const f = await fixture();
    try {
      await f.store.commitForkFromSource({
        sessionID: parentId,
        build: (source) => bundle(source.session, source.messages),
      });
      const original = (await f.store.messages({ sessionID: parentId }))[0]!.parts[0]!;
      if (original.type !== "text") throw new Error("Missing text");
      await f.store.savePart({ ...original, text: "changed" });
      expect((await f.store.messages({ sessionID: childId }))[0]!.parts[0]).toMatchObject({
        text: largeText,
      });
      expect((await f.store.messages({ sessionID: parentId }))[0]!.parts[0]).toMatchObject({
        text: "changed",
      });
    } finally {
      await f.close();
    }
  });

  it("copies large Pi payloads and remaps nested metadata", async () => {
    const f = await fixture();
    try {
      const result = await f.store.commitForkFromSource({
        sessionID: parentId,
        build(source) {
          expect(source.messages[0]?.parts[0]).toMatchObject({ text: largeText });
          return bundle(source.session, source.messages);
        },
      });
      expect(result.id).toBe(childId);
      const messages = await f.store.messages({ sessionID: childId });
      expect(messages[0]!.parts[0]).toMatchObject({
        text: largeText,
        metadata: { nested: [null, { v: 1 }], nullValue: null },
      });
      expect(messages[0]!.parts[1]).toMatchObject({
        callID: "copied-call",
        state: {
          input: { payload: largeText, nullable: null },
          output: largeText,
          attachments: [
            { id: "attachment-0-0", sessionID: childId, messageID: "copied-0", url: largeText },
          ],
        },
      });
      expect((await f.store.messages({ sessionID: parentId }))[0]!.parts[1]).toMatchObject({
        callID: "original-call",
      });
      const raw = new DatabaseSync(f.dbPath, { readOnly: true });
      expect(messages[0]!.info).toMatchObject({ modelSelection: { modelId: "model" } });
      expect(
        raw.prepare("select name from sqlite_schema where name in ('message','part')").all(),
      ).toEqual([]);
      expect(raw.prepare("pragma quick_check").get()).toMatchObject({ quick_check: "ok" });
      raw.close();
    } finally {
      await f.close();
    }
  });

  it.each([
    "afterChild",
    "afterMessages",
    "afterGoal",
    "afterEntries",
    "afterInput",
    "afterCommandFact",
    "beforeCommit",
  ] as const)("rolls back all child rows and command facts after %s", async (fault) => {
    const f = await fixture(fault);
    try {
      await expect(
        f.store.commitForkFromSource({
          sessionID: parentId,
          build: (source) => bundle(source.session, source.messages),
        }),
      ).rejects.toThrow();
      expect(await f.store.getSession(childId)).toBeNull();
      expect(await f.store.messages({ sessionID: childId })).toEqual([]);
      expect(
        await f.store.sessionEntries({ sessionID: parentId, type: "v4/command_fact" }),
      ).toEqual([]);
      expect(await f.store.messages({ sessionID: parentId })).toHaveLength(1);
    } finally {
      await f.close();
    }
  });

  it("returns the same durable child for concurrent retries", async () => {
    const f = await fixture();
    try {
      const request: ForkFromSourceInput = {
        sessionID: parentId,
        build: (source) => bundle(source.session, source.messages),
      };
      const [first, second] = await Promise.all([
        f.store.commitForkFromSource(request),
        f.store.commitForkFromSource(request),
      ]);
      expect(second.id).toBe(first.id);
      expect(await f.store.messages({ sessionID: childId })).toHaveLength(1);
      expect(
        await f.store.sessionEntries({ sessionID: parentId, type: "v4/command_fact" }),
      ).toHaveLength(1);
    } finally {
      await f.close();
    }
  });

  it.each(["message", "part", "collision"] as const)(
    "rejects an invalid %s copy without changing another session",
    async (kind) => {
      const f = await fixture();
      try {
        const siblingId = "sibling" as never;
        await f.store.createSession({
          id: siblingId,
          projectID: "project" as never,
          slug: "sibling",
          workspaceID: buildServerRemoteWorkspaceIdentity({
            serverId: "fixture",
            workspacePath: "/workspace",
          }),
          directory: "/workspace",
          title: "sibling",
          version: "test",
        });
        await f.store.saveMessage({
          id: "sibling-message" as never,
          sessionID: siblingId,
          role: "user",
          time: { created: 1 },
          agent: "build",
          tools: {},
        });
        await f.store.savePart({
          id: "sibling-part" as never,
          sessionID: siblingId,
          messageID: "sibling-message" as never,
          type: "text",
          text: "sibling body",
        });
        const before = await f.store.messages({ sessionID: siblingId });
        await expect(
          f.store.commitForkFromSource({
            sessionID: parentId,
            build(source) {
              const result = bundle(source.session, source.messages);
              if (kind === "message")
                result.copySources!.messages["copied-0"] = "sibling-message" as never;
              if (kind === "part")
                result.copySources!.parts["copied-0-0"] = "sibling-part" as never;
              if (kind === "collision") {
                result.messages[0]!.parts[0]!.id = result.messages[0]!.parts[1]!.id;
              }
              return result;
            },
          }),
        ).rejects.toThrow();
        expect(await f.store.getSession(childId)).toBeNull();
        expect(await f.store.messages({ sessionID: siblingId })).toEqual(before);
      } finally {
        await f.close();
      }
    },
  );

  it("rolls back a throwing or asynchronous planner and releases the transaction", async () => {
    const f = await fixture();
    try {
      await expect(
        f.store.commitForkFromSource({
          sessionID: parentId,
          build() {
            throw new Error("planner failed");
          },
        }),
      ).rejects.toThrow("planner failed");
      await expect(
        f.store.commitForkFromSource({
          sessionID: parentId,
          build: (async (source) =>
            bundle(source.session, source.messages)) as unknown as ForkFromSourceInput["build"],
        }),
      ).rejects.toThrow("must be synchronous");
      expect(await f.store.getSession(childId)).toBeNull();
      await expect(
        f.store.commitForkFromSource({
          sessionID: parentId,
          build: (source) => bundle(source.session, source.messages),
        }),
      ).resolves.toMatchObject({ id: childId });
    } finally {
      await f.close();
    }
  });

  it("preserves JSON scalar types when rewriting existing metadata", async () => {
    const f = await fixture();
    try {
      const message = (await f.store.messages({ sessionID: parentId }))[0]!;
      await f.store.saveMessage({
        ...message.info,
        metadata: {
          flag: false,
          nullable: "old",
          dropped: 1,
          ids: Array.from({ length: 1500 }, (_, index) => `source-${index}`),
        },
      });
      await f.store.commitForkFromSource({
        sessionID: parentId,
        build(source) {
          const result = bundle(source.session, source.messages);
          result.messages[0]!.info.metadata = {
            ...result.messages[0]!.info.metadata,
            flag: true,
            ids: Array.from({ length: 1500 }, (_, index) => `child-${index}`),
            nullable: null,
            dropped: undefined,
          };
          return result;
        },
      });
      expect((await f.store.messages({ sessionID: childId }))[0]!.info.metadata).toMatchObject({
        flag: true,
        ids: Array.from({ length: 1500 }, (_, index) => `child-${index}`),
        nullable: null,
      });
      expect((await f.store.messages({ sessionID: childId }))[0]!.info.metadata).not.toHaveProperty(
        "dropped",
      );
    } finally {
      await f.close();
    }
  });

  it("keeps hidden reminder text available for model selection", async () => {
    const f = await fixture();
    try {
      const message = (await f.store.messages({ sessionID: parentId }))[0]!;
      await f.store.saveMessage({
        ...message.info,
        semantics: {
          origin: "migration",
          kind: "system_reminder",
          uiVisibility: "hidden",
          providerVisibility: "visible",
          transcriptVisibility: "hidden",
        },
      });
      await f.store.commitForkFromSource({
        sessionID: parentId,
        build(source) {
          expect(source.messages[0]!.parts[0]).toMatchObject({ text: largeText });
          expect(source.messages[0]!.parts[1]).toHaveProperty("state.output", largeText);
          return bundle(source.session, source.messages);
        },
      });
    } finally {
      await f.close();
    }
  });

  it("preserves Pi order independently of message timestamps", async () => {
    const f = await fixture();
    try {
      await f.store.commitMessageBundle({
        sessionID: parentId,
        messages: Array.from({ length: 270 }, (_, index) => {
          const id = ("ordered-" + index) as never;
          return {
            info: {
              id,
              sessionID: parentId,
              role: "user" as const,
              time: { created: 270 - index },
              agent: "build",
            },
            parts: [
              {
                id,
                sessionID: parentId,
                messageID: id,
                type: "text" as const,
                text: String(index),
              },
            ],
          };
        }),
      });
      const before = await f.store.messages({ sessionID: parentId });
      await f.store.commitForkFromSource({
        sessionID: parentId,
        build: (source) => bundle(source.session, source.messages),
      });
      const after = await f.store.messages({ sessionID: childId });
      expect(
        after.map((message) => (message.parts[0]!.type === "text" ? message.parts[0]!.text : "")),
      ).toEqual(
        before.map((message) => (message.parts[0]!.type === "text" ? message.parts[0]!.text : "")),
      );
      expect(after.map((message) => message.info.metadata?.forkOrigin?.messageId)).toEqual(
        before.map((message) => message.info.id),
      );
    } finally {
      await f.close();
    }
  });
});
