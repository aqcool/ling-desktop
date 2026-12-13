#!/usr/bin/env node
import { glob, readFile, rm } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parse } from "yaml";

export async function clean(root) {
  // runtime 子包和插件都由工作区清单声明，预留目录没有 package.json，不能清理。
  const { packages } = parse(await readFile(join(root, "pnpm-workspace.yaml"), "utf8"));
  const dirs = new Set([root]);
  for await (const manifest of glob(
    packages.map((p) => p + "/package.json"),
    { cwd: root, exclude: ["**/node_modules/**"] },
  )) {
    dirs.add(join(root, dirname(manifest)));
  }
  for (const dir of dirs) {
    const targets = ["dist", "node_modules"];
    if (dir === join(root, "apps/desktop")) targets.push("out");
    for (const name of targets) await rm(join(dir, name), { force: true, recursive: true });
  }
}

if (import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await clean(resolve(import.meta.dirname, ".."));
}
