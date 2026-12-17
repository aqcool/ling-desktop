import { access, readFile, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import {
  createDaemonServiceDescriptor,
  serviceDescriptorPath,
  unregisterService,
  type ServicePlatform,
  type ServiceDescriptor,
  type ServiceCommandExecutor,
} from "../platform/serviceManager.js";
import { resolveCanonicalServerRoot, type ServerLayout } from "./paths.js";

export async function unregisterInstalledService(layout: ServerLayout): Promise<void> {
  const platform = currentServicePlatform();
  const descriptor = createDaemonServiceDescriptor({ platform, layout });
  const descriptorPath = serviceDescriptorPath(layout, descriptor);
  // 卸载先解除 OS 服务注册，再清理 descriptor/data root；否则 systemd/launchd 可能
  // 在目录删除后继续拉起一个找不到 runtime 的孤儿服务。
  if (await pathExists(descriptorPath)) await unregisterService(descriptor, descriptorPath);
  await unregisterLegacyServiceForRoot(layout);
}

export async function hasLegacyServiceRegistration(layout: ServerLayout): Promise<boolean> {
  return (await legacyRegistrations(layout)).length > 0;
}

export async function unregisterLegacyServiceForRoot(
  layout: ServerLayout,
  executor?: ServiceCommandExecutor,
): Promise<boolean> {
  const registrations = await legacyRegistrations(layout);
  for (const { descriptor, path } of registrations) {
    await unregisterService(descriptor, path, executor);
    await rm(path, { force: true });
  }
  return registrations.length > 0;
}

// 只查固定文件名会漏掉带路径哈希的旧服务，导致旧 daemon 被复用。启动和卸载共用同一份识别规则。
async function legacyRegistrations(layout: ServerLayout) {
  const platform = currentServicePlatform();
  const current = createDaemonServiceDescriptor({ platform, layout });
  const currentPath = serviceDescriptorPath(layout, current);
  const legacyEntry = current.kind + ".service";
  const extension = platform === "darwin" ? ".plist" : platform === "linux" ? ".service" : ".json";
  const registrations: { descriptor: ServiceDescriptor; path: string }[] = [];
  const entries = await readdir(layout.serviceDir, { withFileTypes: true }).catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return [];
      throw error;
    },
  );
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const path = join(layout.serviceDir, entry.name);
    const fixed = entry.name === legacyEntry;
    if (path === currentPath || (!fixed && !entry.name.endsWith(extension))) continue;
    const content = await readFile(path, "utf8");
    if (!(await legacyDescriptorBelongsToRoot(content, platform, layout.serverRoot))) continue;
    const name = descriptorNameFromContent(content, platform, entry.name);
    if (!name || name === current.name) continue;
    if (
      !fixed &&
      (entry.name !== name + extension ||
        !/^com\.(?:[a-z0-9-]+\.)?ling\.server\.[a-f0-9]{8}$/u.test(name))
    )
      continue;
    registrations.push({ descriptor: { kind: current.kind, name, content }, path });
  }
  return registrations;
}

function currentServicePlatform(): ServicePlatform {
  return process.platform === "darwin" || process.platform === "linux" ? process.platform : "win32";
}

async function pathExists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function legacyDescriptorBelongsToRoot(
  content: string,
  platform: ServicePlatform,
  serverRoot: string,
): Promise<boolean> {
  if (serviceDescriptorBelongsToRoot(content, platform, serverRoot)) return true;
  const declaredRoot = extractServerRoot(content, platform);
  if (!declaredRoot) return false;
  try {
    return (await resolveCanonicalServerRoot(declaredRoot)) === serverRoot;
  } catch {
    return false;
  }
}

function extractServerRoot(content: string, platform: ServicePlatform): string | null {
  if (platform === "win32") {
    try {
      const parsed = JSON.parse(content) as { args?: unknown };
      if (!Array.isArray(parsed.args)) return null;
      const index = parsed.args.indexOf("--server-root");
      return index >= 0 && typeof parsed.args[index + 1] === "string"
        ? parsed.args[index + 1]
        : null;
    } catch {
      return null;
    }
  }
  const match =
    platform === "darwin"
      ? content.match(/<string>--server-root<\/string><string>([^<]+)<\/string>/u)
      : content.match(/'--server-root'\s+'((?:[^']|'\\'\\'\\'')*)'/u);
  return match?.[1]?.replaceAll("'\\''", "'") ?? null;
}

function descriptorNameFromContent(
  content: string,
  platform: ServicePlatform,
  entry: string,
): string | null {
  if (platform === "darwin")
    return content.match(/<key>Label<\/key><string>([^<]+)<\/string>/u)?.[1] ?? null;
  if (platform === "win32") {
    try {
      const parsed = JSON.parse(content) as { taskName?: unknown };
      return typeof parsed.taskName === "string" ? parsed.taskName : null;
    } catch {
      return null;
    }
  }
  return entry.endsWith(".service") ? entry.slice(0, -".service".length) : null;
}

export function serviceDescriptorBelongsToRoot(
  content: string,
  platform: ServicePlatform,
  serverRoot: string,
): boolean {
  if (platform === "win32") {
    try {
      const parsed = JSON.parse(content) as { args?: unknown };
      if (!Array.isArray(parsed.args)) return false;
      const index = parsed.args.indexOf("--server-root");
      return index >= 0 && parsed.args[index + 1] === serverRoot;
    } catch {
      return false;
    }
  }
  const encodedRoot =
    platform === "darwin"
      ? serverRoot
          .replaceAll("&", "&amp;")
          .replaceAll("<", "&lt;")
          .replaceAll(">", "&gt;")
          .replaceAll('"', "&quot;")
      : `'${serverRoot.replaceAll("'", "'\\''")}'`;
  return platform === "darwin"
    ? content.includes(`<string>--server-root</string><string>${encodedRoot}</string>`)
    : content.includes(`'--server-root' ${encodedRoot}`);
}
