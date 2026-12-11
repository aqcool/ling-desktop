#!/usr/bin/env node
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { basename, resolve } from "node:path";
import { writeFile } from "node:fs/promises";
import { runCommand } from "../../../scripts/spawn-command.mjs";
import { buildPiWorker } from "../../../scripts/build-desktop-pi.mjs";
import { stageBuiltinProviderConfig } from "../../../scripts/builtin-provider-config.mjs";
import { stageCredentialKeyring } from "../../../scripts/stage-credential-keyring.mjs";
import { BUNDLED_NPM_VERSION, stageBundledNpm } from "./bundled-npm-assets.mjs";
import { getTargetPlatform } from "./target-platform.mjs";

const desktopRoot = resolve(import.meta.dirname, "..");
const repoRoot = resolve(desktopRoot, "../..");
const platformKey = getTargetPlatform().key;
const glmDir = resolve(desktopRoot, "bundled-agents", platformKey, "glm");
const entry = "pi.cjs";

const browserUseRequiredRuntimePaths = [
  "scripts/browser-client.mjs",
  "docs/api.json",
  "docs/documents.json",
  "docs/overview.md",
  // documents.json 已暴露 recording lookup，桌面安装包不能复用缺少正文的 runtime。
  "docs/recording.md",
  "docs/workflow.md",
  "skills/control-browser/SKILL.md",
  "skills/web-gui-tester/SKILL.md",
];
// 文档插件（documents / pdf / presentations / spreadsheets）的查看面板由共享包
const officialPluginPackages = [
  {
    packageName: "@zcode/browser-use-plugin",
    relativePath: "plugins/browser",
    requiresRuntime: true,
    requiredRuntimePaths: browserUseRequiredRuntimePaths,
    runtimeBuildScript: "scripts/build.mjs",
    stagedPath: "packages/browser-use-plugin",
  },
  {
    packageName: "@zcode/node-repl-host",
    relativePath: "plugins/node-repl-host",
    requiresRuntime: true,
    requiredRuntimePaths: ["dist/mcp/server.js"],
    runtimeBuildScript: "scripts/build.mjs",
    stagedPath: "packages/node-repl-host",
  },
];
const includedOfficialPluginTopLevelPaths = new Set([
  ".mcp.json",
  ".zcode-plugin",
  "README.md",
  // Electron 生产资源复制有独立白名单，遗漏 agents 会让首启 filesystem seed 永久缺少子代理。
  "agents",
  "commands",
  "dist",
  "docs",
  "hooks",
  "output-styles",
  "package.json",
  "scripts",
  "skills",
  "templates",
]);
const excludedOfficialPluginAssetNames = new Set([
  ".DS_Store",
  ".venv",
  "__pycache__",
  "node_modules",
]);

function shouldCopyOfficialPluginAsset(sourcePath) {
  const name = basename(sourcePath);
  return !excludedOfficialPluginAssetNames.has(name) && !name.endsWith(".pyc");
}
// 开发、E2E、安装包使用同一份清单。插件脚本直接打包 TS 源码，无需 CLI 声明或预编译产物。
function buildOfficialPluginRuntimes() {
  for (const plugin of officialPluginPackages) {
    if (!plugin.requiresRuntime) continue;
    runCommand(process.execPath, [plugin.runtimeBuildScript], {
      cwd: resolve(repoRoot, plugin.relativePath),
    });
    assertOfficialPluginRuntime(plugin);
  }
}

function assertOfficialPluginRuntime(plugin) {
  const pluginRoot = resolve(repoRoot, plugin.relativePath);
  for (const relativePath of plugin.requiredRuntimePaths) {
    const runtimePath = resolve(pluginRoot, ...relativePath.split("/"));
    if (!existsSync(runtimePath)) {
      throw new Error(`[prepare:agent-bundle] missing official plugin runtime: ${runtimePath}`);
    }
  }
}

function stageOfficialPlugins() {
  for (const plugin of officialPluginPackages) {
    const sourceRoot = resolve(repoRoot, plugin.relativePath);
    const manifestPath = resolve(sourceRoot, ".zcode-plugin", "plugin.json");
    if (!existsSync(manifestPath)) {
      throw new Error(`[prepare:agent-bundle] missing official plugin manifest: ${manifestPath}`);
    }

    const targetRoot = resolve(glmDir, plugin.stagedPath);
    mkdirSync(targetRoot, { recursive: true });
    for (const entryName of includedOfficialPluginTopLevelPaths) {
      const sourcePath = resolve(sourceRoot, entryName);
      if (!existsSync(sourcePath)) continue;
      cpSync(sourcePath, resolve(targetRoot, entryName), {
        recursive: true,
        filter: shouldCopyOfficialPluginAsset,
      });
    }
    for (const relativePath of plugin.requiredSeedPaths ?? []) {
      const stagedAssetPath = resolve(targetRoot, ...relativePath.split("/"));
      if (!existsSync(stagedAssetPath)) {
        throw new Error(
          `[prepare:agent-bundle] missing staged official plugin seed asset: ${stagedAssetPath}`,
        );
      }
    }
    console.log(`[prepare:agent-bundle] staged official plugin ${plugin.stagedPath}`);
  }
}

// stdio MCP 的 npm/npx 回退（用户没装 Node 时由 Electron Node 运行随包 npm）。
// tarball 按 sha512 缓存在 node_modules/.cache，重复打包不再下载。
async function stageBundledNpmRuntime() {
  const stagedRoot = await stageBundledNpm({
    cacheDir: resolve(repoRoot, "node_modules", ".cache", "zcode-bundled-npm"),
    glmDir,
  });
  console.log(`[prepare:agent-bundle] staged npm@${BUNDLED_NPM_VERSION} into ${stagedRoot}`);
}

buildOfficialPluginRuntimes();
if (!process.argv.includes("--plugins-only")) {
  // 清理旧入口和旧平台产物，避免打包或开发环境拾取上一版 CLI。
  rmSync(glmDir, { recursive: true, force: true });
  mkdirSync(glmDir, { recursive: true });
  await buildPiWorker({ outfile: resolve(glmDir, entry) });
  await stageBuiltinProviderConfig({ directory: resolve(glmDir, "provider") });
  await stageCredentialKeyring({
    sourceRoot: resolve(repoRoot, "packages/shared"),
    targetRoot: glmDir,
    platformKey,
  });
  stageOfficialPlugins();
  if (!process.argv.includes("--dev")) await stageBundledNpmRuntime();
  const meta = {
    runtime: "electron-node",
    entry,
    platform: platformKey,
    source: "packages/runtime/workspace/src/desktop.ts",
  };
  await writeFile(resolve(glmDir, ".node-bundle-meta.json"), JSON.stringify(meta, null, 2) + "\n");
  console.log("[prepare:agent-bundle] Pi ready", resolve(glmDir, entry));
}
