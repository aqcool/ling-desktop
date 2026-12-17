import { createHash, randomUUID } from "node:crypto";
import { dirname } from "node:path";
import { homedir } from "node:os";
import type { HookDataSyncPayload, DataSyncImportResultItem } from "@ling/shared";
import { piHookSchema, type PiHook } from "@ling/shared/pi-resources";
import { hookPath, readPiHooks, updatePiHooks } from "../hooks/hooksService.js";
import { checkRemoteSyncDirectoryWriteAccess } from "#src/remote-sync/remoteSyncWriteAccess.js";
import type { IDataSyncCategoryService } from "./contract.js";
import { stableStringify } from "./syncUtils.js";

const hash = (value: unknown) => createHash("sha256").update(stableStringify(value)).digest("hex");
function keyOf({ event, matcher, type, command, args, shell }: PiHook) {
  return hash([event, matcher ?? null, type, command, args ?? [], shell ?? null]);
}
function contentHash({ id: _id, enabled: _enabled, ...rest }: PiHook) {
  return hash(rest);
}
async function entries() {
  return new Map((await readPiHooks(hookPath())).map((row) => [keyOf(row), row]));
}
export function createHookDataSyncMethods(): IDataSyncCategoryService<HookDataSyncPayload> {
  return {
    async listSyncItems() {
      return {
        homeDir: homedir(),
        items: [...(await entries())].map(([key, row]) => ({
          key,
          name: [row.event, row.matcher].filter(Boolean).join(" · "),
          description: [row.command, ...(row.args ?? [])].join(" "),
          enabled: row.enabled,
          contentHash: contentHash(row),
        })),
      };
    },
    async getSyncContentHashes({ keys }) {
      const rows = await entries();
      return {
        hashes: Object.fromEntries(
          keys.filter((key) => rows.has(key)).map((key) => [key, contentHash(rows.get(key)!)]),
        ),
      };
    },
    async checkSyncWriteAccess() {
      return checkRemoteSyncDirectoryWriteAccess(dirname(hookPath()));
    },
    async exportSyncItems({ keys }) {
      const rows = await entries();
      return {
        sourceHomeDir: homedir(),
        items: keys.map((key) => {
          const definition = rows.get(key);
          if (!definition) throw new Error("Missing Pi hook");
          return { key, definition };
        }),
      };
    },
    async importSyncItems({ items, payload }) {
      const results: DataSyncImportResultItem[] = [];
      const incoming = new Map(payload.items.map((item) => [item.key, item.definition]));
      await updatePiHooks(hookPath(), (rows) => {
        for (const { key, mode, expectedTargetHash } of items) {
          const parsed = piHookSchema.strict().safeParse(incoming.get(key));
          if (!parsed.success || keyOf(parsed.data) !== key) {
            results.push({ key, status: "failed", error: "Invalid Pi hook" });
            continue;
          }
          const index = rows.findIndex((row) => keyOf(row) === key);
          const old = rows[index];
          if (mode === "createOnly" && !old) {
            rows.push({ ...parsed.data, id: randomUUID() });
            results.push({ key, status: "created" });
          } else if (mode !== "createOnly" && old && contentHash(old) === expectedTargetHash) {
            rows[index] = { ...parsed.data, id: old.id, enabled: old.enabled };
            results.push({ key, status: "updated" });
          } else results.push({ key, status: "conflict" });
        }
        return rows;
      });
      return { results };
    },
  };
}
