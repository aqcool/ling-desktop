import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { resolve as resolvePath } from "node:path";
import { DESKTOP_PI_BUNDLE, REMOTE_AGENT_RUNTIME } from "@ling/shared";

const packagedResourcesPath =
  typeof (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath === "string"
    ? (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath
    : null;

function resolveExistingPath(candidates: Array<string | null | undefined>): string | null {
  for (const candidate of candidates) {
    if (candidate && existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function resolvePlatformScopedBundledAgentRoots(moduleDir?: string): Array<string | null> {
  const platformKey = `${process.platform}-${process.arch}`;
  return [
    resolvePath(process.cwd(), "bundled-agents", platformKey),
    resolvePath(process.cwd(), "apps", "desktop", "bundled-agents", platformKey),
    // pnpm --filter @ling/server dev 的工作目录是 packages/server。
    resolvePath(process.cwd(), "..", "..", "apps", "desktop", "bundled-agents", platformKey),
    moduleDir
      ? resolvePath(moduleDir, "..", "..", "..", "apps", "desktop", "bundled-agents", platformKey)
      : null,
    moduleDir ? resolvePath(moduleDir, "..", "..", "bundled-agents", platformKey) : null,
  ];
}

// 远端只运行 Server 部署的包装脚本，旧的本地 GLM 路径不能抢占 SSH 启动入口。
export function findRemoteAgentWrapper(): string | null {
  const wrapper = resolvePath(
    homedir(),
    ".ling",
    "server",
    "agents",
    REMOTE_AGENT_RUNTIME.bundledResourceDir,
    REMOTE_AGENT_RUNTIME.wrapperName(process.platform),
  );
  return existsSync(wrapper) ? wrapper : null;
}

/** 只查找随桌面分发的 Pi，避免误用远程 Agent 或历史安装的 CLI。 */
export function findDesktopPiBundle(): string | null {
  if (packagedResourcesPath && existsSync(resolvePath(packagedResourcesPath, "app.asar"))) {
    // 安装包缺少入口时拒绝从 cwd 加载同名脚本，防止工作区文件冒充桌面进程。
    return resolveExistingPath([resolvePath(packagedResourcesPath, ...DESKTOP_PI_BUNDLE)]);
  }
  return resolveExistingPath(
    resolvePlatformScopedBundledAgentRoots(import.meta.dirname).map((root) =>
      root ? resolvePath(root, ...DESKTOP_PI_BUNDLE) : null,
    ),
  );
}
