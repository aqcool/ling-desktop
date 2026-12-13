import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readdir, mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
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
    ["packages/runtime", "@ling/pi-runtime", 'import "@ling/workspace-runtime"'],
    ["packages/runtime/workspace", "@ling/workspace-runtime", "export {}"],
    ["plugins/browser", "@ling/browser-use-plugin", 'import "@ling/pi-runtime"'],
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

test("clean removes nested workspace outputs without walking into non-packages", async (t) => {
  const cwd = await mkdtemp(join(tmpdir(), "ling-clean-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const dirs = ["packages/runtime/session", "plugins/browser", "apps/desktop"];
  await writeFile(
    join(cwd, "pnpm-workspace.yaml"),
    "packages: ['apps/*', 'plugins/*', 'packages/runtime/*']\n",
  );
  for (const dir of [...dirs, "packages/future"]) {
    for (const name of ["dist", "node_modules"])
      await mkdir(join(cwd, dir, name), { recursive: true });
    await writeFile(join(cwd, dir, "package.json"), "{}");
  }
  await mkdir(join(cwd, "apps/desktop/out"));
  await mkdir(join(cwd, "plugins/reserved/dist"), { recursive: true });
  await writeFile(join(cwd, "plugins/reserved/dist/keep"), "keep");
  const { clean } = await import("../clean.mjs");
  await clean(cwd);
  for (const dir of dirs) {
    assert.equal(await readFile(join(cwd, dir, "package.json"), "utf8"), "{}");
    for (const file of ["dist", "node_modules"])
      await assert.rejects(readdir(join(cwd, dir, file)), { code: "ENOENT" });
  }
  await assert.rejects(readdir(join(cwd, "apps/desktop/out")), { code: "ENOENT" });
  assert.deepEqual(await readdir(join(cwd, "packages/future/dist")), []);
  assert.deepEqual(await readdir(join(cwd, "plugins/reserved/dist")), ["keep"]);
});

test("Windows packaging rejects architecture drift even without optional helpers", async () => {
  const { resolveElectronBuilderWindowsTarget } =
    await import("../../apps/desktop/scripts/target-platform.mjs");
  const target = { os: "win32", arch: "arm64", key: "win32-arm64" };
  assert.deepEqual(resolveElectronBuilderWindowsTarget(3, target), target);
  assert.throws(() => resolveElectronBuilderWindowsTarget(1, target), /win32-x64/);
  assert.throws(() => resolveElectronBuilderWindowsTarget(0, target), /unsupported/);
});
