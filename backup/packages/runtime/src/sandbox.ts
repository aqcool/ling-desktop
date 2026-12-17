import type { DesktopSession } from "./contract.js";
import { spawn } from "node:child_process";
import { access, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { finished } from "node:stream/promises";
import { rootCertificates } from "node:tls";
import { piSandboxEnvironment } from "@ling/shared";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import {
  defineTool,
  createBashToolDefinition,
  createPowerShellToolDefinition,
} from "@earendil-works/pi-coding-agent";

declare const PI_BUNDLED_NODE: boolean;
const runner = fileURLToPath(
  new URL(
    typeof PI_BUNDLED_NODE !== "undefined" && PI_BUNDLED_NODE
      ? "./pi-sandbox.cjs"
      : "./sandbox-runner.mjs",
    import.meta.url,
  ),
);

type Turn = Exclude<Parameters<DesktopSession>[0], { compact: true }>;
export function sandboxBash(cwd: string, readOnly: boolean, current: () => Turn | undefined) {
  const grants = new Set<string>();
  const windows = process.platform === "win32";
  const createShell = windows ? createPowerShellToolDefinition : createBashToolDefinition;
  const tool = createShell(cwd, {
    exposeSessionEnvironment: false,
    operations: {
      async exec(command, _directory, { onData, timeout, signal }) {
        signal?.throwIfAborted();
        try {
          await access(runner);
        } catch {
          throw new Error("Pi sandbox: 沙箱组件缺失，请重新安装桌面端，命令未执行。");
        }
        // macOS 隔离后 curl 无法使用系统信任服务。仅提供 Node 内置公共根证书，
        // 由父进程持有临时目录，避免超时或取消强杀 runner 后残留。
        const certDir =
          process.platform === "darwin"
            ? await mkdtemp(join(tmpdir(), "pi-sandbox-ca-"))
            : undefined;
        try {
          const args = [runner, readOnly ? "--readonly" : "--workspace", command];
          if (certDir) {
            const cert = join(certDir, "roots.pem");
            await writeFile(cert, rootCertificates.join("\n"), { flag: "wx", mode: 0o400 });
            args.push(cert);
          }
          signal?.throwIfAborted();
          const child = spawn(process.execPath, args, {
            cwd,
            detached: !windows,
            windowsHide: true,
            stdio: ["ignore", "pipe", "pipe", "ipc"],
            env: piSandboxEnvironment(process.platform, process.env),
          });
          // 更换命令时不能沿用上一次的审批。超时杀掉子进程也要同时撤销弹窗。
          const lifecycle = new AbortController();
          child.once("exit", () => lifecycle.abort());
          child.on("message", async (message) => {
            let allowed = false;
            try {
              const turn = current();
              if (
                !turn ||
                !message ||
                typeof message !== "object" ||
                !("host" in message) ||
                !("port" in message)
              )
                return;
              const { host, port } = message;
              if (
                typeof host !== "string" ||
                !/^[a-zA-Z0-9._:[\]-]{1,253}$/.test(host) ||
                typeof port !== "number" ||
                !Number.isInteger(port) ||
                port < 1 ||
                port > 65535
              )
                return;
              const target = host.toLowerCase() + ":" + port;
              const dialogSignal = AbortSignal.any([turn.signal, lifecycle.signal]);
              allowed =
                grants.has(target) ||
                (await turn.confirm(
                  crypto.randomUUID(),
                  "sandbox_network",
                  { host, port },
                  "Allow connection to " + target + "?",
                  dialogSignal,
                  () => grants.add(target),
                ));
            } catch {
              // 代理请求无法确认时拒绝，不能按工具免审批策略放行联网。
              allowed = false;
            } finally {
              if (child.connected) child.send(allowed, () => {});
            }
          });
          // 增加 IPC 后 Node 的 spawn 类型不再推断两个显式 pipe。
          child.stdout!.on("data", onData);
          let certError = false;
          child.stderr!.on("data", (data: Buffer) => {
            if (data.includes("curl: (60)")) certError = true;
            onData(data);
          });
          // 沙箱代理、命令和后代同属独立进程组，结束时一起回收。
          function stop() {
            if (!child.pid) return;
            // Windows 没有 POSIX 进程组，关闭 IPC 通知 runner 终止整个 MXC 容器。
            if (windows) {
              lifecycle.abort();
              if (child.connected) child.disconnect();
              return;
            }
            try {
              process.kill(-child.pid, "SIGKILL");
            } catch (error) {
              if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error;
            }
          }
          let timedOut = false;
          const timer = timeout
            ? setTimeout(() => {
                timedOut = true;
                stop();
              }, timeout * 1000)
            : undefined;
          signal?.addEventListener("abort", stop, { once: true });
          if (!windows) child.once("exit", stop);
          try {
            // 父进程主动断开 IPC 后 Node 可能不发 close。分别等待退出和两个输出流结束。
            const [[exitCode]] = await Promise.all([
              once(child, "exit"),
              finished(child.stdout!),
              finished(child.stderr!),
            ]);
            if (signal?.aborted) throw new Error("aborted");
            if (timedOut) throw new Error("timeout:" + timeout);
            if (exitCode === 60 && certError) {
              onData(
                Buffer.from(
                  "\nPi sandbox: HTTPS 证书校验失败。请检查站点证书链、系统时间和网络代理的证书配置。\n",
                ),
              );
            }
            return { exitCode };
          } finally {
            clearTimeout(timer);
            signal?.removeEventListener("abort", stop);
          }
        } finally {
          if (certDir) await rm(certDir, { recursive: true, force: true });
        }
      },
    },
  });
  // 保留 Pi 的 bash 工具标识，确保审批和子任务都只调用隔离后的实现。
  return defineTool({ ...tool, name: "bash" });
}
