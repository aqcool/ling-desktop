import { chmod, readFile, rm } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import sharedPackage from "../../../../../packages/shared/package.json" with { type: "json" };
import { stageBuiltinProviderConfig } from "../../../../../scripts/builtin-provider-config.mjs";
import { stageThirdPartyNotices } from "../../../../../scripts/third-party-notices.mjs";

const cliRoot = resolve(import.meta.dirname, "..");
const projectRoot = resolve(cliRoot, "../..");
const executableFileMode = 0o755;
const packageJsonFile = "package.json";
const rootPackageVersionError = "Root package.json must define a non-empty string version.";
export const resolveBuildExternal = () => [
  "@zcode/tui",
  "playwright-core",
  "koffi",
  "@napi-rs/keyring",
];

export const readZodBuildVersion = async () => {
  const sharedPackage = JSON.parse(
    await readFile(resolve(projectRoot, "../../packages/shared/package.json"), "utf8"),
  );
  const version = sharedPackage.dependencies?.zod;
  if (typeof version !== "string" || !/^4\.\d+\.\d+$/.test(version)) {
    throw new Error("packages/shared must pin one exact Zod v4 version.");
  }
  return version;
};

import { createZodDedupePlugin } from "../../../../../scripts/zod-bundle.mjs";
export { createZodDedupePlugin, assertZodBundleIdentity } from "../../../../../scripts/zod-bundle.mjs";

export const readRootPackageVersion = async ({ root = projectRoot } = {}) => {
  const packageJson = JSON.parse(await readFile(resolve(root, packageJsonFile), "utf8"));

  if (typeof packageJson.version !== "string" || packageJson.version.trim() === "") {
    throw new Error(rootPackageVersionError);
  }

  return packageJson.version;
};

export const resolveBuildAliases = ({
  rootDirectory = projectRoot,
} = {}) => ({
  "@zcode/shared-types": resolve(rootDirectory, "../../packages/runtime/shared-types/dist/index.js"),
  // esbuild 会按前缀改写。曾多次漏加新子路径，导致入口文件被误当成目录；
  // 直接从包的公开 exports 派生，并将通用入口放在最后，避免两份清单漂移。
  ...Object.fromEntries(
    Object.entries(sharedPackage.exports)
      .sort(([a], [b]) => Number(a === ".") - Number(b === "."))
      .map(([subpath, target]) => [
        subpath === "." ? "@zcode/shared" : `@zcode/shared/${subpath.slice(2)}`,
        resolve(rootDirectory, "../../packages/shared", target),
      ]),
  ),
  "@zcode/session-runtime": resolve(rootDirectory, "../../packages/runtime/session/dist/index.js"),
});

// Pi 的 ESM 模块初始化时按 import.meta.url 创建 require，CJS 缺省会把它编译成 undefined。
export const cjsModuleUrl = {
  banner: { js: 'const __zcodeModuleUrl = require("node:url").pathToFileURL(__filename).href;' },
  // 打包后没有独立的 Pi node_modules。使用 SDK 的内嵌 jiti 和虚拟模块解析扩展导入。
  define: { "import.meta.url": "__zcodeModuleUrl", PI_BUNDLED_NODE: "true" },
};

export const buildCli = async ({
  cliDirectory = cliRoot,
  rootDirectory = projectRoot,
  minify = false,
  sourcemap = true,
  env = process.env,
  version = readRootPackageVersion({
    root: rootDirectory,
  }),
} = {}) => {
  const cliVersion = await version;
  const outfile = resolve(cliDirectory, "dist/zcode.cjs");
  const sourcemapFile = `${outfile}.map`;

  await stageBuiltinProviderConfig({
    root: resolve(rootDirectory, "../.."),
    directory: resolve(cliDirectory, "dist/provider"),
    env,
  });

  await build({
    banner: {
      js: `#!/usr/bin/env node\n${cjsModuleUrl.banner.js}`,
    },
    bundle: true,
    define: {
      ...cjsModuleUrl.define,
      __CLI_VERSION__: JSON.stringify(cliVersion),
    },
    entryPoints: [resolve(cliDirectory, "src/main.ts")],
    // Ink 7 and yoga-layout use top-level await, so the CJS CLI bundle loads the TUI
    // through Node's native dynamic import path instead of forcing esbuild to lower it.
    // playwright-core 依赖运行时 package assets 与 require.resolve，相比内联 bundle 必须保持外置。
    // managed headless adapter 只在显式 --browser-use=headless 时延迟加载，不影响 app-server/普通 CLI。
    // koffi 会按当前平台动态 require 原生 `.node` 文件；内联会让 esbuild 遍历所有
    // 平台产物并直接报 "No loader is configured for .node"。运行时仍从依赖包加载，
    // SEA 资源由 build-sea 的 native asset 收集阶段单独处理。
    external: resolveBuildExternal(),
    format: "cjs",
    keepNames: minify,
    legalComments: "none",
    logLevel: "info",
    minify,
    metafile: true,
    plugins: [createZodDedupePlugin({ expectedV4Version: await readZodBuildVersion() })],
    outfile,
    platform: "node",
    sourcemap,
    // 远端 SSH 运行时仍支持 Node 22。
    target: "node22",
    alias: resolveBuildAliases({ cliDirectory, rootDirectory }),
  });

  if (!sourcemap) {
    await rm(sourcemapFile, { force: true });
  }

  await chmod(outfile, executableFileMode);
  // zcode.cjs 内联了第三方代码；dist 旁的伴随声明供发行 CLI 与统一分发包（build-zcode）复制。
  await stageThirdPartyNotices(resolve(cliDirectory, "dist"), resolve(rootDirectory, "../.."));
};

const entryPath = process.argv[1];
if (entryPath && import.meta.url === pathToFileURL(entryPath).href) {
  await buildCli();
}
