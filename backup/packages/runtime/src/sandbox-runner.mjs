import { spawn } from "node:child_process";
import { once } from "node:events";
import { constants } from "node:fs";
import { access, mkdtemp, readdir, realpath, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { homedir, tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { pipeline } from "node:stream/promises";
import { SandboxManager } from "@anthropic-ai/sandbox-runtime";

const windows = process.platform === "win32";
const ipc = process.channel !== undefined;
const checking = process.argv[2] === "--check";
const advice = {
  platform: "当前平台不支持命令沙箱",
  shell: "请检查 /bin/bash 和 PATH 中的 env 是否可执行",
  seatbelt: "系统 sandbox-exec 不可用，请检查 macOS 系统组件",
  rg: "请安装 ripgrep (rg)",
  bwrap: "请安装或更新 bubblewrap (bwrap)，并检查用户命名空间权限",
  socat: "请安装 socat",
  seccomp: "apply-seccomp 不可用，请重新安装对应架构的桌面端",
  isolation: "系统不满足隔离要求，请检查系统权限和沙箱依赖版本",
};

const executable = (path) =>
  access(path, constants.X_OK).then(
    () => true,
    () => false,
  );
// 打包后不能靠全局 npm 或源码目录中的辅助程序代替随包的 Linux 隔离组件。
const applyPath =
  process.platform === "linux" && import.meta.url.endsWith(".cjs")
    ? fileURLToPath(new URL(`./vendor/seccomp/${process.arch}/apply-seccomp`, import.meta.url))
    : undefined;

async function checkEnvironment() {
  if (!["darwin", "linux"].includes(process.platform)) return ["platform"];
  const issues = new Set();
  const envPaths = (process.env.PATH ?? "").split(":").filter((dir) => dir.startsWith("/"));
  if (
    !(await executable("/bin/bash")) ||
    !(await Promise.all(envPaths.map((dir) => executable(join(dir, "env"))))).some(Boolean)
  ) {
    issues.add("shell");
  }
  if (process.platform === "darwin" && !(await executable("/usr/bin/sandbox-exec")))
    issues.add("seatbelt");
  if (applyPath && !(await executable(applyPath))) issues.add("seccomp");
  const { errors, warnings } = await SandboxManager.checkDependenciesAsync();
  // 官方库把 seccomp 缺失等隔离降级归为 warning。仍须阻止执行，并给出具体处理办法。
  for (const problem of [...errors, ...warnings]) {
    if (/ripgrep/i.test(problem)) issues.add("rg");
    else if (/socat/i.test(problem)) issues.add("socat");
    else if (/seccomp/i.test(problem)) issues.add("seccomp");
    else if (/bubblewrap|bwrap/i.test(problem)) issues.add("bwrap");
    else issues.add("isolation");
  }
  return [...issues];
}

// 同一命令对相同目标只询问一次。串行等待不同目标，审批走独立 IPC，命令无法通过输出伪造回答。
const decisions = new Map();
let queue = Promise.resolve();
function askNetwork({ host, port }) {
  if (!port) return Promise.resolve(false);
  const key = host.toLowerCase() + ":" + port;
  if (decisions.has(key)) return decisions.get(key);
  const decision = queue
    .then(async () => {
      if (!process.connected) return false;
      const answer = once(process, "message");
      process.send({ host, port });
      return (await answer)[0] === true;
    })
    .catch(() => false);
  decisions.set(key, decision);
  queue = decision;
  return decision;
}

async function runWindows(command, cwd) {
  // IPC 在探测或启动期间也可能被关闭，不能在取消后留下容器。
  if (ipc && !process.connected) throw new Error("命令已取消");
  const child = await SandboxManager.spawnSandboxed(
    "[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)\n" + command,
    { cwd, binShell: "powershell" },
  );
  const stop = () => child.kill();
  process.once("disconnect", stop);
  try {
    if (ipc && !process.connected) stop();
    const { stdout, stderr } = child;
    const [result] = await Promise.all([
      child.wait(),
      stdout && pipeline(stdout, process.stdout, { end: false }),
      stderr && pipeline(stderr, process.stderr, { end: false }),
    ]);
    process.exitCode = result.exitCode;
  } finally {
    process.off("disconnect", stop);
    child.dispose();
  }
}

// SandboxManager 的代理与配置属于进程，每个命令单独初始化，不能跨会话共享。
async function main() {
  const [, , mode, command, cert] = process.argv;
  // Windows 必须用实际 MXC 策略探测，默认的依赖检查面向 srt-win。
  const issues = windows ? [] : await checkEnvironment();
  if (checking && !windows) {
    process.stdout.write(JSON.stringify(issues));
    return;
  }
  if (issues.length) throw new Error(issues.map((code) => advice[code]).join("，"));
  if (!checking && mode !== "--readonly" && mode !== "--workspace")
    throw new Error("无效的命令沙箱模式");
  const cwd = windows ? await realpath(process.cwd()) : process.cwd();
  const home = windows ? await realpath(homedir()) : homedir();
  if (cwd === dirname(cwd) || !relative(home, cwd))
    throw new Error("请选择具体项目目录，不能使用主目录或磁盘根目录");
  const ca = process.platform === "darwin" && cert ? cert : undefined;
  const literal = (path) => ({ path, literal: true });
  const protectedPaths = [
    ".git",
    ".env",
    // 仅保护 .env 会漏掉 .env.local 等已有配置。按字面路径传入，避免目录名中的通配符改变范围。
    ...(await readdir(cwd)).filter((name) => /^\.env\./i.test(name)),
    ".pi",
    ".ling",
    ".ssh",
    ".aws",
    ".gnupg",
    ".npmrc",
    ".netrc",
    ".kube",
    ".config",
  ].map((name) => literal(join(cwd, name)));
  const privateDirs = (
    windows
      ? [home, join(process.env.SystemDrive, "Users")]
      : [
          home,
          "/Users",
          "/home",
          "/root",
          "/private/tmp",
          "/tmp",
          "/var/folders",
          "/private/var/folders",
        ]
  ).map(literal);
  await SandboxManager.initialize(
    {
      ...(windows ? { windows: { backend: "mxc" } } : {}),
      ...(applyPath ? { seccomp: { applyPath } } : {}),
      network: { allowedDomains: [], deniedDomains: [] },
      filesystem: {
        denyRead: [...privateDirs, ...protectedPaths],
        allowRead: [literal(cwd), ...(ca ? [literal(ca)] : [])],
        allowWrite: mode === "--workspace" ? [literal(cwd)] : [],
        denyWrite: [
          ...protectedPaths,
          // MXC 把 denyWrite 同时映射为拒绝读取，只读时仅省略写入授权。
          ...(!windows && mode === "--readonly" ? [literal(cwd)] : []),
          ...(ca ? [literal(dirname(ca))] : []),
        ],
      },
    },
    askNetwork,
  );
  if (!SandboxManager.isSandboxingEnabled()) throw new Error("隔离环境初始化失败，请检查系统依赖");
  if (windows) {
    if (SandboxManager.getWindowsBackend()?.backend !== "mxc") throw new Error("MXC 不可用");
    if (checking) return;
    return runWindows(command, cwd);
  }
  const { argv, env } = await SandboxManager.wrapWithSandboxArgv(command, "/bin/bash");
  const child = spawn(argv[0], argv.slice(1), {
    env: ca
      ? {
          ...env,
          SSL_CERT_FILE: ca,
          CURL_CA_BUNDLE: ca,
          REQUESTS_CA_BUNDLE: ca,
          GIT_SSL_CAINFO: ca,
        }
      : env,
    stdio: ["ignore", "inherit", "inherit"],
  });
  const [code] = await once(child, "exit");
  process.exitCode = code ?? 1;
}

async function run() {
  let scratch;
  try {
    if (windows) {
      // SRT 会放行整个 TEMP。仅授予本次命令的临时目录，避免误放行其中的项目。
      scratch = await mkdtemp(join(tmpdir(), "ling-mxc-"));
      process.env.TEMP = process.env.TMP = scratch;
    }
    await main();
    if (checking && windows) process.stdout.write("[]");
  } catch (error) {
    if (checking && windows) process.stdout.write(JSON.stringify(["mxc"]));
    else {
      process.stderr.write("Pi sandbox: 沙箱启动失败，未在沙箱外重试。" + error.message + "\n");
      process.exitCode = 1;
    }
  } finally {
    if (process.connected) process.disconnect();
    await SandboxManager.reset();
    if (scratch) await rm(scratch, { recursive: true, force: true });
  }
}

void run();
