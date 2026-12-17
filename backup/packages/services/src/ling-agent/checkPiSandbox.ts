import { execFile } from "node:child_process";
import { access } from "node:fs/promises";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { piSandboxEnvironment, piSandboxIssuesSchema, type PiSandboxIssue } from "@ling/shared";
import { findDesktopPiBundle } from "#src/runtime-tools/providerRuntimeResolver.js";

// 只允许本机自带的检测入口，不接收项目路径、命令或渲染端提供的环境变量。
export async function checkPiSandbox(): Promise<PiSandboxIssue[]> {
  if (!["darwin", "linux", "win32"].includes(process.platform)) return ["platform"];
  // Server 的 Pi 与 server-core 同目录，不能从工作区或外部命令参数寻找检测脚本。
  const server = import.meta.filename?.endsWith("server-core.js");
  const bundle = server ? join(import.meta.dirname, "ling.cjs") : findDesktopPiBundle();
  if (!bundle) return ["runner"];
  const cwd = dirname(bundle);
  const runner = join(cwd, "pi-sandbox.cjs");
  try {
    await access(runner);
  } catch {
    return ["runner"];
  }
  try {
    const { stdout } = await promisify(execFile)(process.execPath, [runner, "--check"], {
      cwd,
      windowsHide: true,
      env: piSandboxEnvironment(process.platform, process.env),
      timeout: 10000,
      killSignal: "SIGKILL",
      maxBuffer: 16384,
    });
    return piSandboxIssuesSchema.parse(JSON.parse(stdout));
  } catch {
    // 旧入口、进程异常、损坏的输出都不能当成“缺失项为空”。
    return ["failed"];
  }
}
