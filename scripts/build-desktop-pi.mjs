import { readFile } from "node:fs/promises";
import { basename, dirname, relative, resolve } from "node:path";
import { build } from "esbuild";
import product from "../package.json" with { type: "json" };
import shared from "../packages/shared/package.json" with { type: "json" };

const root = resolve(import.meta.dirname, "..");

async function readZodPackage(file, cache) {
  for (let dir = dirname(file); dir !== dirname(dir); dir = dirname(dir)) {
    if (basename(dir) !== "zod") continue;
    if (!cache.has(dir)) {
      cache.set(
        dir,
        readFile(resolve(dir, "package.json"), "utf8").then((text) => {
          const manifest = JSON.parse(text);
          return { root: dir, version: manifest.version };
        }),
      );
    }
    return cache.get(dir);
  }
  return undefined;
}

function createZodDedupePlugin(expectedV4Version) {
  return {
    name: "ling-zod-dedupe",
    setup(builder) {
      const packages = new Map();
      const cache = new Map();
      builder.onResolve({ filter: /^zod(?:\/|$)/ }, async (args) => {
        if (args.pluginData?.lingZodResolving) return;
        const resolved = await builder.resolve(args.path, {
          importer: args.importer,
          resolveDir: args.resolveDir,
          kind: args.kind,
          pluginData: { lingZodResolving: true },
        });
        if (resolved.errors.length || resolved.external) return resolved;
        const pkg = await readZodPackage(resolved.path, cache);
        if (!pkg) return resolved;
        if (pkg.version.startsWith("4.") && pkg.version !== expectedV4Version) {
          throw new Error(`Expected Zod v4 ${expectedV4Version}, found ${pkg.version}: ${pkg.root}`);
        }
        if (!packages.has(pkg.version)) packages.set(pkg.version, pkg.root);
        return {
          ...resolved,
          path: resolve(packages.get(pkg.version), relative(pkg.root, resolved.path)),
          pluginData: args.pluginData,
        };
      });
    },
  };
}

export function buildPiWorker({ outfile, entryPoint = "packages/runtime/workspace/src/desktop.ts" }) {
  return build({
    absWorkingDir: root,
    entryPoints: [entryPoint],
    outfile,
    bundle: true,
    metafile: true,
    conditions: ["ling-source"],
    platform: "node",
    target: "node24",
    format: "cjs",
    external: ["playwright-core", "koffi", "@napi-rs/keyring"],
    minify: true,
    keepNames: true,
    sourcemap: false,
    legalComments: "none",
    // 单文件运行时中 Pi 的扩展加载器要从真实入口创建 require。
    banner: { js: 'const __piModuleUrl = require("node:url").pathToFileURL(__filename).href;' },
    define: {
      "import.meta.url": "__piModuleUrl",
      PI_BUNDLED_NODE: "true",
      __DESKTOP_VERSION__: JSON.stringify(product.version),
    },
    plugins: [createZodDedupePlugin(shared.dependencies.zod)],
  });
}
