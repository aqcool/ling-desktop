import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";

const exec = promisify(execFile);

test("dependency graph follows workspace manifests across apps, nested packages and plugins", async (t) => {
  const cwd = await mkdtemp(join(tmpdir(), "ling-layout-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  async function add(path, content) {
    const file = join(cwd, path);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, content);
  }
  await add(
    "pnpm-workspace.yaml",
    "packages:\n  - apps/*\n  - packages/*\n  - packages/runtime/*\n  - plugins/*\n",
  );
  await add("apps/mobile/README.md", "Reserved");
  for (const [dir, name, code] of [
    ["apps/desktop", "@ling/desktop", 'import "@ling/pi-runtime"'],
    ["packages/runtime", "@ling/pi-runtime", 'import "@zcode/workspace-runtime"'],
    ["packages/runtime/workspace", "@zcode/workspace-runtime", "export {}"],
    ["plugins/browser", "@zcode/browser-use-plugin", 'import "@ling/pi-runtime"'],
  ]) {
    await add(dir + "/package.json", JSON.stringify({ name }));
    await add(dir + "/src/index.ts", code);
  }
  await exec(
    process.execPath,
    [
      resolve(import.meta.dirname, "../dependency-graph.mjs"),
      "--format",
      "json",
      "-o",
      "graph.json",
    ],
    { cwd },
  );
  const graph = JSON.parse(await readFile(join(cwd, "graph.json"), "utf8"));
  assert.deepEqual(graph.edges, [
    { from: "apps/desktop/src/index.ts", to: "packages/runtime/src/index.ts" },
    { from: "packages/runtime/src/index.ts", to: "packages/runtime/workspace/src/index.ts" },
    { from: "plugins/browser/src/index.ts", to: "packages/runtime/src/index.ts" },
  ]);
});
