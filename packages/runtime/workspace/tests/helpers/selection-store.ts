import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSqliteSessionStore } from "@ling/adapters/storage";
export async function createSelectionStoreFixture() {
  const root = await mkdtemp(join(tmpdir(), "app-selection-"));
  const dbPath = join(root, "sessions.sqlite");
  const store = await createSqliteSessionStore({ dbPath });
  return {
    store,
    async dispose() {
      store.close();
      await rm(root, { recursive: true, force: true });
    },
  };
}
