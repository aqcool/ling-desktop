import { fork, execFile } from "node:child_process";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { collectBareModuleSpecifiers } from "../src/packaging/stageDependencies.js";
import { SERVER_CREDENTIAL_FORMAT, SERVER_CREDENTIAL_FORMAT_ENV } from "../src/contracts.js";
import { prepareServerCredentialFile } from "@ling/shared/credential-security";
import { ensureServerInstallOwnership } from "../src/runtime/installationOwnership.js";
import { resolveServerLayout } from "../src/runtime/paths.js";
import { SERVER_CLI_DEFINES } from "../tsup.config.js";

describe("server cli tsup config", () => {
  it("requires an upgrade from pre-Pi servers and enables lifecycle control on this release", async () => {
    const { SOURCE_SERVER_LIFECYCLE_CONTROL_MIN_VERSION, compareCompatibilityVersions } =
      await import("@ling/shared");
    const current = JSON.parse(SERVER_CLI_DEFINES.__LING_VERSION__);
    const minimum = JSON.parse(SERVER_CLI_DEFINES.__LING_MIN_COMPATIBLE_VERSION__);
    expect(compareCompatibilityVersions(minimum, "0.1.2")).toBeGreaterThan(0);
    expect(
      compareCompatibilityVersions(current, SOURCE_SERVER_LIFECYCLE_CONTROL_MIN_VERSION),
    ).toBeGreaterThanOrEqual(0);
  });

  it("does not embed a separate model catalog", () => {
    expect(SERVER_CLI_DEFINES).not.toHaveProperty("__LING_BUILTIN_PROVIDER_CONFIG_JSON__");
  });

  it("embeds the product version and the Source Server compatibility floor", () => {
    const rootPackageJson = JSON.parse(
      readFileSync(resolve(import.meta.dirname, "../../../package.json"), "utf8"),
    ) as { version: string; lingCompatibility?: { minCompatibleVersion?: string } };

    expect(JSON.parse(SERVER_CLI_DEFINES.__LING_VERSION__)).toBe(rootPackageJson.version);
    // 缺少这个 define 时 shared 的 LING_MIN_COMPATIBLE_VERSION 会回退为产品版本，
    // Desktop 与远端 Server 的兼容性判定就失去了独立的下限。
    expect(JSON.parse(SERVER_CLI_DEFINES.__LING_MIN_COMPATIBLE_VERSION__)).toBe(
      rootPackageJson.lingCompatibility?.minCompatibleVersion ?? rootPackageJson.version,
    );
  });
});

const execFileAsync = promisify(execFile);
const packageRoot = resolve(import.meta.dirname, "..");
const require = createRequire(import.meta.url);
const tsupCli = join(dirname(require.resolve("tsup/package.json")), "dist/cli-default.js");

describe("real ESM Server bundle", () => {
  let runtimeDir = "";

  beforeAll(async () => {
    runtimeDir = await mkdtemp(join(tmpdir(), "ling-server-bundle-"));
    await execFileAsync(process.execPath, [tsupCli, "--out-dir", runtimeDir, "--silent"], {
      cwd: packageRoot,
      timeout: 25_000,
    });
    await writeFile(join(runtimeDir, "package.json"), '{"type":"module"}\n', "utf8");
    await symlink(
      resolve(packageRoot, "../../node_modules"),
      join(runtimeDir, "node_modules"),
      process.platform === "win32" ? "junction" : "dir",
    );
  }, 45_000);

  afterAll(async () => {
    if (runtimeDir) await rm(runtimeDir, { recursive: true, force: true });
  });

  it("loads the real ESM Server CLI bundle before handling a version probe", async () => {
    // Bug 原因：源码测试不会经过真实 ESM 打包，模拟发行包也不会加载真实 services。
    // 必须执行实际 ESM 产物，才能捕获间接依赖 yazl 内的 require("fs") 启动崩溃。
    const { stdout } = await execFileAsync(
      process.execPath,
      [join(runtimeDir, "server-cli.js"), "--version", "--json"],
      {
        cwd: runtimeDir,
        // 不继承测试加载器；发行入口需要依靠 Node 自身的模块加载规则启动。
        env: { ...process.env, NODE_OPTIONS: "" },
        timeout: 10_000,
      },
    );
    expect(JSON.parse(stdout)).toEqual({
      product: "ling-server",
      version: expect.any(String),
    });
  });

  it("boots the bundled Server Core and completes the supervisor handshake", async () => {
    // 版本探测只运行 CLI，无法发现 Core 引入 Pi MCP 后在加载模块时崩溃。
    const home = await mkdtemp(join(runtimeDir, "home-"));
    const layout = resolveServerLayout(join(home, ".ling/server"));
    await ensureServerInstallOwnership(layout);
    await prepareServerCredentialFile({
      sharedFilePath: layout.sharedCredentialsFile,
      serverFilePath: layout.serverCredentialsFile,
    });
    const child = fork(join(runtimeDir, "server-core.js"), ["1"], {
      cwd: runtimeDir,
      execArgv: [],
      env: {
        ...process.env,
        NODE_OPTIONS: "",
        HOME: home,
        USERPROFILE: home,
        LING_DATA_BASE_DIR: home,
        LING_SERVER_ROOT: layout.serverRoot,
        [SERVER_CREDENTIAL_FORMAT_ENV]: String(SERVER_CREDENTIAL_FORMAT),
        PI_CODING_AGENT_DIR: join(home, ".pi/agent"),
      },
      timeout: 15000,
    });
    const exited = once(child, "exit");
    try {
      const [message] = await Promise.race([once(child, "message"), exited]);
      expect(message, message?.message).toMatchObject({
        type: "ready",
        generation: 1,
        port: expect.any(Number),
      });
      child.send({ command: "shutdown" });
      expect(await exited).toEqual([0, null]);
    } finally {
      if (child.exitCode === null && child.signalCode === null) child.kill();
      await exited;
    }
  }, 20000);

  it("keeps the Feishu SDK as a staged runtime dependency of Server Core", async () => {
    // Bug 原因：SDK 内联进 ESM 后，其 CJS 依赖 require Node 内置模块会抛 Dynamic require；
    // esbuild 懒初始化只跑一次，重试拿到半初始化模块，远端飞书长连接报
    // "EventDispatcher is not a constructor"。SDK 必须保留为裸导入，由 staging 随包携带。
    const source = await readFile(join(runtimeDir, "server-core.js"), "utf8");
    expect(source).not.toContain("@larksuiteoapi/node-sdk/es/index.js");
    expect(source).not.toContain("@larksuiteoapi/node-sdk/lib/index.js");
    expect(collectBareModuleSpecifiers(source)).not.toContain("@larksuiteoapi/node-sdk");
  });
});

it("keeps the Pi package manager external to the ESM bundle", async () => {
  const { default: config } = await import("../tsup.config.js");
  expect(config).toMatchObject({
    external: expect.arrayContaining(["@earendil-works/pi-coding-agent"]),
  });
});
