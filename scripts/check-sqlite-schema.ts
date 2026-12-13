#!/usr/bin/env -S pnpm exec tsx
// 基线是实际迁移产物；校验旧列/主键/索引兼容，并要求 schema 变更显式更新可审阅基线。
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { TaskIndexRepo } from "../packages/services/src/session/taskIndexRepo.js";
import {
  inspectTasksMigrationKind,
  runTasksDatabaseMigrations,
} from "../packages/services/src/session/tasksDatabase/migrations.js";
import { getTasksIndexDatabasePath, setDataBaseDir } from "../packages/services/src/paths.js";
import { SQLITE_MIGRATIONS } from "../packages/runtime/adapters/src/storage/session-store/migrations.js";
import { sqliteMigrations } from "../packages/shared/src/sqlite-migrations/index.js";
import { assertAdditiveSchema, dumpSqliteSchema } from "./sqlite-schema-contract.mjs";

process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const update = process.argv.includes("--update");
const base =
  process.env.CI_MERGE_REQUEST_DIFF_BASE_SHA || process.env.SQLITE_SCHEMA_BASE_REF || "HEAD";
const exec = promisify(execFile);
await exec("git", ["rev-parse", "--verify", `${base}^{commit}`]);
const directory = await mkdtemp(join(tmpdir(), "ling-schema-check-"));
const cli = new DatabaseSync(":memory:");
setDataBaseDir(directory);
const repos = [new TaskIndexRepo()];
try {
  await checkTasksMigrationChecksum();
  for (const repo of repos) await repo.ensureReady();
  const app = new DatabaseSync(getTasksIndexDatabasePath(), { readOnly: true });
  let appSql: string;
  try {
    appSql = dumpSqliteSchema(app);
  } finally {
    app.close();
  }
  await sqliteMigrations.migrate(cli, SQLITE_MIGRATIONS, {
    database: "cli",
    backupDirectories: [directory],
    appliedAtColumn: "time_applied",
  });
  const schemas = [
    ["packages/services/src/project-storage/schema.baseline.sql", appSql],
    [
      "packages/runtime/adapters/src/storage/session-store/catalog.baseline.sql",
      dumpSqliteSchema(cli),
    ],
  ];
  for (const [path, current] of schemas) {
    // 旧基线来自目标 git 状态；修改本地基线不能绕过只增约束。
    let previous: string | undefined;
    try {
      previous = (await exec("git", ["show", `${base}:${path}`])).stdout;
    } catch {
      /* 首次引入该库的基线时没有历史文件。 */
    }
    if (previous) assertAdditiveSchema(previous, current);
    if (update) await writeFile(path, current);
    else {
      const baseline = await readFile(path, "utf8");
      assertAdditiveSchema(baseline, current);
      assertAdditiveSchema(current, baseline);
      if (baseline !== current)
        throw new Error(`Schema baseline differs: ${path}; review then run pnpm db:schema:update`);
    }
    console.log(`SQLite schema compatible: ${path}`);
  }
} finally {
  for (const repo of repos.toReversed()) repo.close();
  cli.close();
  setDataBaseDir(null);
  await rm(directory, { recursive: true, force: true });
}

async function checkTasksMigrationChecksum() {
  const db = new DatabaseSync(":memory:");
  try {
    await runTasksDatabaseMigrations(db);
    const journal = db.prepare("UPDATE tasks_schema_migration SET checksum = ? WHERE id = ?");
    const id = "0001_adopt_task_schema";
    assert.equal(inspectTasksMigrationKind(db), "none");
    db.exec("BEGIN IMMEDIATE");
    // 事务内直接执行 runner；只检查启动快路径会漏掉锁内的校验。
    assert.deepEqual((await runTasksDatabaseMigrations(db, { transactionOpen: true })).applied, []);
    journal.run("3e8337b015d94b05dd31a6003f3acc649e821794cfa288bc0af3022698bd4d17", id);
    assert.throws(() => inspectTasksMigrationKind(db), {
      kind: "checksum_mismatch",
      migrationId: id,
    });
    db.exec("BEGIN IMMEDIATE");
    await assert.rejects(
      runTasksDatabaseMigrations(db, {
        transactionOpen: true,
        migration: { kind: "upgrade", executedCount: 0, committedCount: 0 },
      }),
      { name: "MigrationChecksumError", migrationId: id },
    );
    console.log("SQLite tasks upgrade: current journal preserved, mismatched checksum rejected");
  } finally {
    db.close();
  }
}
