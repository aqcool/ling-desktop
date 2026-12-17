import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { access, chmod, copyFile, mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeWebReadableStream } from "node:stream/web";
import { fileURLToPath, pathToFileURL } from "node:url";
import { SERVER_RUNTIME_NODE_VERSION } from "../contracts.js";
import {
  currentServerTarget,
  supportedServerTargets,
  type ServerTarget,
} from "../runtime/manifest.js";
import { stageRelease } from "./stage.js";
import { resolveHostTarCommand } from "./tarCommand.js";
import { resolveNodeDistBase } from "./nodeDistMirror.js";

const log = (...args: unknown[]): void => console.log("[stage]", ...args);

async function pathExists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function findRepoRoot(startDir: string): Promise<string> {
  let current = resolve(startDir);
  while (true) {
    if (await pathExists(join(current, "pnpm-workspace.yaml"))) return current;
    const parent = dirname(current);
    if (parent === current)
      throw new Error("Unable to locate workspace root (pnpm-workspace.yaml)");
    current = parent;
  }
}

async function runCommand(
  command: string,
  args: readonly string[],
  cwd: string,
  env = process.env,
): Promise<void> {
  await new Promise<void>((resolvePromise, rejectPromise) => {
    const child = spawn(command, [...args], { cwd, env, stdio: ["ignore", "inherit", "inherit"] });
    child.once("error", rejectPromise);
    child.once("exit", (code) => {
      if (code === 0) resolvePromise();
      else
        rejectPromise(new Error(`${command} ${args.join(" ")} exited with code ${code ?? "null"}`));
    });
  });
}

async function downloadFile(url: string, destinationPath: string): Promise<void> {
  const response = await fetch(url, { redirect: "follow" });
  if (!response.ok || !response.body) {
    throw new Error(`Download failed: HTTP ${response.status} (${url})`);
  }
  // DOM fetch 的 ReadableStream 与 node:stream/web 的同名类型在 @types/node 下不兼容，
  // 这里做一次显式桥接；运行时对象本身就是 Node 的 web stream。
  const body = response.body as unknown as NodeWebReadableStream<Uint8Array>;
  await pipeline(Readable.fromWeb(body), createWriteStream(destinationPath, { flags: "w" }));
}

// 旧下载脚本退役后，直接从同一版本的 Node 发行包取二进制和许可。
// 仅含二进制的旧缓存无法证明许可来源，不能用于发行。
export async function ensureNodeRuntime(repoRoot: string, target: ServerTarget) {
  const version = SERVER_RUNTIME_NODE_VERSION;
  const windows = target.startsWith("win32-");
  const name = `node-v${version}-${target.replace(/^win32-/u, "win-")}`;
  const archive = `${name}.${windows ? "zip" : "tar.xz"}`;
  const dir = join(repoRoot, "node_modules/.cache/ling-server-cli", `node-v${version}-${target}`);
  const binary = join(dir, windows ? "node.exe" : "node");
  const licensePath = join(dir, "LICENSE");
  if (!(await pathExists(binary)) || !(await pathExists(licensePath))) {
    const temp = await mkdtemp(join(tmpdir(), "ling-server-node-"));
    try {
      const file = join(temp, archive);
      const executable = windows ? "node.exe" : "bin/node";
      await downloadFile(`${resolveNodeDistBase()}/v${version}/${archive}`, file);
      await runCommand(
        resolveHostTarCommand(),
        [windows ? "-xf" : "-xJf", file, "-C", temp, `${name}/${executable}`, `${name}/LICENSE`],
        repoRoot,
      );
      await mkdir(dir, { recursive: true });
      await copyFile(join(temp, name, executable), binary);
      await chmod(binary, 0o755);
      await copyFile(join(temp, name, "LICENSE"), licensePath);
    } finally {
      await rm(temp, { force: true, recursive: true });
    }
  }
  const license = await readFile(licensePath, "utf8");
  if (!license.trim()) throw new Error(`Empty Node license for ${target}`);
  const source = JSON.stringify(
    { version, archive, url: `https://nodejs.org/dist/v${version}/${archive}` },
    null,
    2,
  );
  return { binary, license, source };
}

async function ensureAgentBundle(repoRoot: string, skipBuild: boolean): Promise<string> {
  const desktop = join(repoRoot, "apps/desktop");
  const bundlePath = join(
    desktop,
    "bundled-agents",
    `${process.platform}-${process.arch}`,
    "pi",
    "pi.cjs",
  );
  // 旧 filter 无匹配包也返回成功。直接构建 Pi，跨目标打包只复用本轮产物。
  if (!skipBuild) {
    await runCommand(
      process.execPath,
      [join(desktop, "scripts/prepare-agent-node-bundle.mjs")],
      repoRoot,
      { ...process.env, LING_TARGET_OS: process.platform, LING_TARGET_ARCH: process.arch },
    );
  }
  await access(bundlePath);
  return bundlePath;
}

function parseTarget(argv: readonly string[]): ServerTarget {
  const index = argv.indexOf("--target");
  if (index < 0) return currentServerTarget();
  const value = argv[index + 1];
  if (!value || !supportedServerTargets.includes(value as ServerTarget)) {
    throw new Error(
      `Invalid --target: ${value ?? "<missing>"} (supported: ${supportedServerTargets.join(", ")})`,
    );
  }
  return value as ServerTarget;
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
  const repoRoot = await findRepoRoot(packageRoot);
  const target = parseTarget(argv);
  const { collectWorkspaceMaterials } = (await import(
    pathToFileURL(join(repoRoot, "scripts/distribution.mjs")).href
  )) as {
    collectWorkspaceMaterials(): Promise<{ notices: string; packageDirs: Map<string, string> }>;
  };
  // 搜索工具已改为可选资源。Windows 仍必须携带负责子进程生命周期的 Job host。
  const nativeToolsDir = join(repoRoot, "node_modules/.cache/ling-server-cli/tools", target);
  if (target.startsWith("win32-")) {
    await access(join(nativeToolsDir, "runtime-host/ling-runtime-host.exe"));
  }

  const distDir = join(packageRoot, "dist");
  if (!(await pathExists(join(distDir, "server-cli.js")))) {
    throw new Error(
      `Missing tsup output in ${distDir}; run pnpm --filter @ling/server-cli build first`,
    );
  }

  const appVersion = (
    JSON.parse(await readFile(join(repoRoot, "package.json"), "utf8")) as { version: string }
  ).version;
  const [agentBundlePath, node, workspace] = await Promise.all([
    ensureAgentBundle(repoRoot, argv.includes("--skip-agent-build")),
    ensureNodeRuntime(repoRoot, target),
    collectWorkspaceMaterials(),
  ]);

  // 沙箱的原生依赖按远端平台构建，不能复制构建机自己的二进制。
  const { buildSandboxRunner } = await import(
    pathToFileURL(join(repoRoot, "scripts/build-desktop-pi.mjs")).href
  );
  const sandboxDir = join(packageRoot, "dist-release", ".sandbox", target);
  await rm(sandboxDir, { recursive: true, force: true });
  const [os, arch] = target.split("-");
  await buildSandboxRunner({ outfile: join(sandboxDir, "pi-sandbox.cjs"), os, arch });
  const staged = await stageRelease({
    sandboxDir,
    target,
    appVersion,
    distDir,
    agentBundlePath,
    nodeBinaryPath: node.binary,
    notices: { thirdParty: workspace.notices, node: node.license, nodeSource: node.source + "\n" },
    workspaceNodeModulesDir: join(repoRoot, "node_modules"),
    workspacePackageDirs: workspace.packageDirs,
    nativeToolsDir,
    officialPluginsDir: join(repoRoot, "plugins"),
    outputDir: join(packageRoot, "dist-release"),
    archive: !argv.includes("--no-archive"),
    componentArchives: !argv.includes("--skip-component-archives"),
  });

  log(`release dir: ${staged.releaseDir}`);
  if (staged.archivePath) log(`archive: ${staged.archivePath}`);
  log(`packaged dependencies: ${staged.packagedDependencies.join(", ")}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
