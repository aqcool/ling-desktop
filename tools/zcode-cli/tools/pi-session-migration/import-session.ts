import { createHash } from "node:crypto";
import { link, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { SessionManager, parseSessionEntries } from "@earendil-works/pi-coding-agent";
import {
  readLegacySessionForMigration,
  type SessionTranscriptMessage,
} from "@zcode/workspace-runtime/session-transcript";
import type { ImportZCodeSessionInput, ImportZCodeSessionResult } from "./contract.js";

const MIGRATION_ENTRY = "zcode-legacy-import";
const HISTORICAL_MODEL = "zcode-legacy";
const EMPTY_USAGE = {
  input: 0,
  output: 0,
  cacheRead: 0,
  cacheWrite: 0,
  totalTokens: 0,
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
};

function historyText(message: SessionTranscriptMessage): string {
  if (!message.parts) return message.content;
  return message.parts
    .flatMap((part) => {
      if (part.type === "text") return [part.text];
      if (part.type === "thought") return [];
      const result = part.output ?? part.error ?? part.status;
      return [`[${part.toolName}]\n${result}`];
    })
    .join("\n\n");
}

export async function importZCodeSession(
  input: ImportZCodeSessionInput,
): Promise<ImportZCodeSessionResult> {
  if (!/^[a-zA-Z0-9_-]+$/.test(input.sessionId)) throw new Error("Invalid ZCode session ID.");

  const source = await readLegacySessionForMigration(input.sessionId, input.dbPath);
  const cwd = await realpath(input.cwd);
  if ((await realpath(source.directory)) !== cwd) {
    throw new Error("The ZCode session belongs to a different workspace.");
  }
  const sourceKey = createHash("sha256").update(source.sourceDbPath).digest("hex");
  const manager = SessionManager.inMemory(cwd, { id: input.sessionId });
  manager.appendSessionInfo(source.title);
  manager.appendCustomEntry(MIGRATION_ENTRY, sourceKey);
  let importedMessages = 0;
  for (const message of source.messages) {
    const content = historyText(message);
    if (!content.trim()) continue;
    manager.appendMessage(
      message.role === "user"
        ? { role: "user", content, timestamp: message.timestamp }
        : {
            role: "assistant",
            content: [{ type: "text", text: content }],
            api: HISTORICAL_MODEL,
            provider: HISTORICAL_MODEL,
            model: HISTORICAL_MODEL,
            usage: EMPTY_USAGE,
            stopReason: "stop",
            timestamp: message.timestamp,
          },
    );
    importedMessages++;
  }
  if (importedMessages === 0) throw new Error("The ZCode session has no importable history.");

  const header = manager.getHeader();
  if (!header) throw new Error("Pi did not initialize the session.");
  const path = join(input.sessionDir, `zcode-${input.sessionId}.jsonl`);
  const entries = [
    { ...header, timestamp: new Date(source.createdAt).toISOString() },
    ...manager.getEntries(),
  ];
  const jsonl = entries.map((entry) => JSON.stringify(entry)).join("\n") + "\n";

  await mkdir(input.sessionDir, { recursive: true });
  const tempDir = await mkdtemp(join(input.sessionDir, ".zcode-import-"));
  const tempPath = join(tempDir, "session.jsonl");
  try {
    await writeFile(tempPath, jsonl, { mode: 0o600, flush: true });
    // 硬链接一次性发布完整文件，同时拒绝覆盖已存在的目标。
    await link(tempPath, path);
    return { path, status: "imported" };
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) throw error;
    const [existingHeader, ...existingEntries] = parseSessionEntries(await readFile(path, "utf8"));
    if (
      existingHeader?.type === "session" &&
      existingHeader.id === input.sessionId &&
      existingHeader.cwd === cwd &&
      existingEntries.some(
        (entry) =>
          entry.type === "custom" &&
          entry.customType === MIGRATION_ENTRY &&
          entry.data === sourceKey,
      )
    ) {
      return { path, status: "already-imported" };
    }
    throw new Error("A different Pi session already occupies the import path.", { cause: error });
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}
