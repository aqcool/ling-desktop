import { isMainThread } from "node:worker_threads";
import { parseArgs } from "node:util";
import {
  buildZCodeToolEnvPassthroughEnv,
  sanitizeZCodeRuntimeEnvInPlace,
} from "@zcode/shared/runtime-env";
import {
  STORAGE_MIGRATION_COMMAND,
  storageMigrationReportSchema,
} from "@zcode/shared/sqlite-migrations";
import { createProtocolProcessLifecycle } from "./process/protocol-lifecycle.js";
import { installProtocolStderrBoundary } from "./process/protocol-stderr.js";
import { installStderrConsoleBoundary } from "./process/protocol-console.js";
import { installCliProcessErrorBoundary } from "./process/process-errors.js";
import { isPluginHostInvocation, runPluginHostCommand } from "./process/plugin-host-command.js";

declare const __DESKTOP_VERSION__: string;

async function main() {
  const argv = process.argv.slice(2);
  const passthrough = buildZCodeToolEnvPassthroughEnv(process.env);
  sanitizeZCodeRuntimeEnvInPlace(process.env);
  Object.assign(process.env, passthrough);
  if (isPluginHostInvocation(argv)) {
    process.exitCode = await runPluginHostCommand(
      {
        argv,
        stdin: process.stdin,
        stdout: process.stdout,
        stderr: process.stderr,
      },
      argv.slice(1),
    );
    return;
  }

  // SDK 和插件的日志不能混入 Host 的 stdio 控制帧，必须先安装边界再加载它们。
  installProtocolStderrBoundary(process.stderr);
  installStderrConsoleBoundary(process.stderr);
  if (argv.length === 1 && argv[0] === "--prepare-plugins") {
    const { resolveZCodePlugins } = await import("./plugins.js");
    await resolveZCodePlugins({ env: process.env, workingDirectory: process.cwd() });
    return;
  }
  if (argv.length === 1 && argv[0] === STORAGE_MIGRATION_COMMAND) {
    const { createConfig, resolvePath } = await import("@zcode/adapters/config");
    const { openStartupSqliteSessionStore } = await import("@zcode/adapters/storage");
    const store = await openStartupSqliteSessionStore({
      dbPath: resolvePath(createConfig({ env: process.env }).config.storage.sessionDbPath),
    });
    try {
      const report = storageMigrationReportSchema.parse({
        version: 1,
        kind: "storage-migrated",
        ...store.migrationResult,
      });
      process.stdout.write(JSON.stringify(report) + "\n");
    } finally {
      store.close();
    }
    return;
  }

  const { values } = parseArgs({
    args: argv,
    options: {
      stdio: { type: "boolean" },
      "prepare-storage": { type: "boolean" },
      cwd: { type: "string" },
      surface: { type: "string" },
    },
  });
  if (!values.stdio || (values.surface && values.surface !== "desktop"))
    throw new Error("Expected desktop Pi stdio invocation");
  const cwd = values.cwd ?? process.cwd();
  const prepareStorageOnly = values["prepare-storage"] === true;
  const lifecycle = prepareStorageOnly ? undefined : createProtocolProcessLifecycle();
  if (lifecycle) {
    process.title = "LING Pi";
    installCliProcessErrorBoundary({
      stderr: process.stderr,
      onFatal: (cause) => lifecycle.requestShutdown(new Error("Pi worker failed", { cause })),
    });
  }
  try {
    if (!prepareStorageOnly) {
      const { prepareCliProviderRuntimeEnv } = await import("./process/provider-runtime-env.js");
      Object.assign(process.env, await prepareCliProviderRuntimeEnv({ argv, env: process.env }));
    }
    lifecycle?.signal.throwIfAborted();
    const { runZCodeProtocolAgent } = await import("./zcode-protocol-entrypoint.js");
    const desktopPi = prepareStorageOnly
      ? undefined
      : (await import("@ling/pi-runtime")).runDesktopSession;
    lifecycle?.signal.throwIfAborted();
    await runZCodeProtocolAgent({
      desktopPi,
      cwd,
      env: process.env,
      lifecycle,
      input: lifecycle?.input,
      prepareStorageOnly,
      presentationSurface: values.surface === "desktop" ? "zcode_desktop" : "terminal",
      version: __DESKTOP_VERSION__,
    });
    // 存储准备结束后，Worker 的 stdin 端口仍可能持有事件循环，Host 会一直等不到退出。
    // 此时数据库已关闭，最后一个控制帧的写回调也已完成，只结束临时 Worker。
    if (prepareStorageOnly && !isMainThread) process.exit(0);
  } catch (error) {
    if (!lifecycle) throw error;
    process.stderr.write(String(error) + "\n");
    process.exitCode = 1;
  } finally {
    await lifecycle?.complete(Number(process.exitCode ?? 0));
  }
}

void main().catch((error) => {
  if (!isMainThread) throw error;
  process.stderr.write(String(error) + "\n");
  process.exitCode = 1;
});
