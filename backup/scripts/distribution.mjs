import { glob, readFile, readdir, realpath, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve, sep } from "node:path";
import { parse } from "yaml";

const root = resolve(import.meta.dirname, "..");

// 从实际安装路径收集声明，hoisted 布局下同名包的嵌套版本也要保留。
export async function collectWorkspaceMaterials() {
  const { packages } = parse(await readFile(join(root, "pnpm-workspace.yaml"), "utf8"));
  const packageDirs = new Map();
  const queue = [root];
  for await (const file of glob(
    packages.map((p) => p + "/package.json"),
    { cwd: root, exclude: ["**/node_modules/**"] },
  )) {
    const dir = resolve(root, file, "..");
    const { name } = JSON.parse(await readFile(join(dir, "package.json"), "utf8"));
    packageDirs.set(name, dir);
    queue.push(dir);
  }

  const visited = new Set();
  const sections = new Map();
  for (const dir of queue) {
    if (visited.has(dir)) continue;
    visited.add(dir);
    const file = join(dir, "package.json");
    const pkg = JSON.parse(await readFile(file, "utf8"));
    if (dir !== root && !packageDirs.has(pkg.name)) {
      const files = (await readdir(dir, { withFileTypes: true }))
        .filter((f) => f.isFile() && /^(licen[sc]e|notice|copying)([._-].*)?$/i.test(f.name))
        .map((f) => f.name)
        .sort();
      const texts = await Promise.all(files.map((name) => readFile(join(dir, name), "utf8")));
      const license = pkg.license?.type ?? pkg.license ?? "Unspecified";
      sections.set(`${pkg.name}@${pkg.version}`, [license, ...texts].join("\n\n"));
    }
    const localRequire = createRequire(file);
    for (const name of Object.keys({ ...pkg.dependencies, ...pkg.optionalDependencies })) {
      if (packageDirs.has(name)) continue;
      const paths = localRequire.resolve.paths(name) ?? [];
      let found = false;
      for (const base of paths) {
        if (!base.startsWith(root + sep)) continue;
        try {
          queue.push(await realpath(join(base, name)));
          found = true;
          break;
        } catch (error) {
          if (error.code !== "ENOENT") throw error;
        }
      }
      if (!found && !pkg.optionalDependencies?.[name])
        throw new Error(`Missing dependency: ${name} for ${pkg.name}`);
    }
  }
  const notices = [...sections.keys()]
    .sort()
    .map((name) => `## ${name}\n\n${sections.get(name)}\n`)
    .join("\n");
  return { packageDirs, notices };
}

export async function stageThirdPartyNotices(directory) {
  const { notices } = await collectWorkspaceMaterials();
  await writeFile(join(directory, "THIRD-PARTY-NOTICES.md"), notices);
}
