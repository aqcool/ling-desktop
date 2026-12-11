import { resolve } from "node:path";
import { build } from "esbuild";
import { createZodDedupePlugin } from "./zod-bundle.mjs";
import product from "../package.json" with { type: "json" };
import shared from "../packages/shared/package.json" with { type: "json" };

const root = resolve(import.meta.dirname, "..");

export function buildPiWorker({ outfile, entryPoint = "packages/runtime/workspace/src/desktop.ts" }) {
  const coverage = process.env.ZCODE_E2E_COVERAGE === "1";
  return build({
    absWorkingDir: root,
    entryPoints: [entryPoint],
    outfile,
    bundle: true,
    metafile: true,
    conditions: ["ling-source", "ling-desktop"],
    platform: "node",
    target: "node24",
    format: "cjs",
    external: ["playwright-core", "koffi", "@napi-rs/keyring"],
    minify: !coverage,
    keepNames: true,
    sourcemap: coverage,
    legalComments: "none",
    // 单文件运行时中 Pi 的扩展加载器要从真实入口创建 require。
    banner: { js: 'const __piModuleUrl = require("node:url").pathToFileURL(__filename).href;' },
    define: {
      "import.meta.url": "__piModuleUrl",
      PI_BUNDLED_NODE: "true",
      __DESKTOP_VERSION__: JSON.stringify(product.version),
    },
    plugins: [createZodDedupePlugin({ expectedV4Version: shared.dependencies.zod })],
  });
}
