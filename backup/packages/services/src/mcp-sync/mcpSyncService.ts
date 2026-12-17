import { homedir } from "node:os";
import { isAbsolute, join, resolve, posix, win32 } from "node:path";
import { getAgentDir, ProjectTrustStore } from "@earendil-works/pi-coding-agent";
import {
  McpClient,
  StdioTransport,
  StreamableHttpTransport,
  validateMcpServerConfig,
  isMcpServerOverride,
} from "@earendil-works/pi-mcp";
import type { McpServerConfig } from "@ling/shared";
import type { IMcpSyncService, PiMcpTarget } from "./mcpSync.js";
import { createMcpDataSyncMethods } from "../data-sync/node.js";
import {
  readJsonObjectFileForUpdate,
  updateJsonObjectFile,
  withAtomicFileLock,
} from "../fs/atomicFileUtils.js";

type Config = Record<string, unknown>;
export interface UserMcpRecord {
  name: string;
  config: McpServerConfig;
  enabled: boolean;
}
export const resolveUserHomeDir = homedir;
export const getUserPiMcpConfigPath = () => join(getAgentDir(), "mcp.json");
export const normalizeMcpNameKey = (name: string) => name.trim().toLowerCase();
export const readServerEnabled = (config: Config) => config.enabled !== false;
export const setServerEnabled = (config: McpServerConfig, enabled: boolean) => ({
  ...config,
  enabled,
});
export function readPiServerMap(file: Config): Record<string, Config> {
  const servers = file.mcpServers;
  if (servers === undefined) return {};
  if (!isRecord(servers) || !Object.values(servers).every(isRecord))
    throw new Error("Invalid mcpServers in mcp.json");
  return servers as Record<string, Config>;
}
export const writePiServerMap = (file: Config, mcpServers: Record<string, Config>) => ({
  ...file,
  mcpServers,
});
export function updatePiMcpFile(path: string, update: (file: Config) => Config) {
  return withAtomicFileLock(path, () => updateJsonObjectFile(path, update));
}
export async function collectEffectiveUserMcpRecords(): Promise<UserMcpRecord[]> {
  const servers = readPiServerMap(await readJsonObjectFileForUpdate(getUserPiMcpConfigPath()));
  return Object.entries(servers).map(([name, config]) => ({
    name,
    config,
    enabled: readServerEnabled(config),
  }));
}
function location(target: PiMcpTarget) {
  if (target.scope === "user") return { path: getUserPiMcpConfigPath(), trusted: true };
  const cwd = target.workspacePath;
  if (target.scope !== "workspace" || !cwd || !isAbsolute(cwd))
    throw new Error("Missing Pi workspace");
  return {
    path: join(cwd, ".pi", "mcp.json"),
    trusted: new ProjectTrustStore(getAgentDir()).get(cwd) === true,
  };
}
async function readPiMcp(target: PiMcpTarget) {
  const info = location(target);
  return { ...info, servers: readPiServerMap(await readJsonObjectFileForUpdate(info.path)) };
}
function current(servers: Record<string, Config>, name: string, expected?: Config) {
  const config = Object.hasOwn(servers, name) ? servers[name] : undefined;
  if (JSON.stringify(config) !== JSON.stringify(expected))
    throw new Error("mcp.json changed. Refresh and retry.");
  return config;
}
function validate(name: string, config: Config) {
  const entry = validateMcpServerConfig(name, config);
  if (entry.kind === "invalid") throw new Error(entry.error);
  return entry;
}
async function baseConfig(target: PiMcpTarget, name: string, config: Config) {
  if (target.scope !== "workspace" || !isMcpServerOverride(config)) return {};
  if (Object.keys(config).some((k) => !["enabled", "exposure", "toolExposure"].includes(k)))
    throw new Error("Invalid Pi project override");
  const { servers } = await readPiMcp({ scope: "user" });
  if (!Object.hasOwn(servers, name)) throw new Error("Missing Pi user server");
  return servers[name];
}
function expandHome(s: string) {
  return s === "~" ? homedir() : s.startsWith("~/") ? join(homedir(), s.slice(2)) : s;
}
function testValues(values?: Record<string, string>) {
  return Object.fromEntries(
    Object.entries(values ?? {}).map(([k, v]) => {
      if (v.startsWith("!")) throw new Error("Command-based secrets require a Pi session");
      return [k, process.env[v] ?? v];
    }),
  );
}
export function createMcpSyncService(): IMcpSyncService {
  return {
    ...createMcpDataSyncMethods(),
    readPiMcp,
    async updatePiMcp(target, change) {
      const { path } = location(target);
      const { name, expected } = change;
      if (!name.trim() || ["__proto__", "constructor", "prototype"].includes(name))
        throw new Error("Invalid MCP server name");
      const base = change.action === "save" ? await baseConfig(target, name, change.config) : {};
      await updatePiMcpFile(path, (file) => {
        const servers = { ...readPiServerMap(file) };
        const old = current(servers, name, expected);
        if (change.action === "save") {
          validate(name, { ...base, ...change.config });
          if (
            Object.keys(servers).some(
              (k) => k !== name && k.replaceAll("-", "_") === name.replaceAll("-", "_"),
            )
          )
            throw new Error("MCP namespace already in use");
          servers[name] = change.config;
        } else if (old && change.action === "delete") delete servers[name];
        else if (old && change.action === "toggle" && typeof change.enabled === "boolean")
          servers[name] = { ...old, enabled: change.enabled };
        else throw new Error("Invalid MCP change");
        return writePiServerMap(file, servers);
      });
      return readPiMcp(target);
    },
    async testPiMcp(target, name, expected) {
      // 测试只能执行用户刚看到的已保存配置，不能让项目在点击后替换命令。
      const { trusted, servers } = await readPiMcp(target);
      const config = current(servers, name, expected);
      if (!trusted || !config || !readServerEnabled(config) || isMcpServerOverride(config))
        throw new Error("Pi server unavailable");
      const entry = validate(name, config);
      const transport =
        entry.kind === "http"
          ? new StreamableHttpTransport({
              url: entry.config.url,
              headers: testValues(entry.config.headers),
            })
          : new StdioTransport({
              command: expandHome(entry.config.command),
              args: entry.config.args?.map(expandHome),
              cwd: resolve(target.workspacePath || homedir(), expandHome(entry.config.cwd ?? ".")),
              env: testValues(entry.config.env),
              stderr: "pipe",
            });
      const client = new McpClient({
        name: "ling",
        version: "1",
        protocol: entry.config.protocol,
        requestTimeoutMs: 10000,
      });
      try {
        await client.connect(transport);
        return (await client.listTools()).map(({ name, description }) => ({ name, description }));
      } catch {
        throw new Error("MCP connection failed. Check configuration and Pi authentication.");
      } finally {
        await client.close();
      }
    },
  };
}
export interface McpPathRewrite {
  sourceHomeDir: string;
  sourceWorkspacePath?: string;
  targetHomeDir: string;
  targetWorkspacePath?: string;
}

/** 只改写 filesystem 类 stdio MCP 的 `args`；其他 MCP 的 args、env、cwd 原样保留。 */
export function rewriteFilesystemMcpConfig(
  name: string,
  config: McpServerConfig,
  paths: McpPathRewrite,
): McpServerConfig {
  if (!isStdioMcpConfig(config) || !isFilesystemMcpServer(name, config)) {
    return config;
  }
  if (!Array.isArray(config.args)) {
    return config;
  }
  return {
    ...config,
    args: config.args.map((arg) => rewritePathArgForRemote(arg, paths)),
  };
}

function isStdioMcpConfig(config: McpServerConfig): boolean {
  const type = typeof config.type === "string" ? config.type.trim().toLowerCase() : "";
  if (!type && typeof config.command === "string" && config.command.trim()) {
    return true;
  }
  return type === "stdio";
}

function isFilesystemMcpServer(name: string, config: McpServerConfig): boolean {
  const normalizedName = name.trim().toLowerCase();
  if (
    normalizedName === "filesystem" ||
    normalizedName === "file-system" ||
    normalizedName === "fs"
  ) {
    return true;
  }
  const haystack = [config.command, ...(Array.isArray(config.args) ? config.args : [])]
    .filter((value): value is string => typeof value === "string")
    .join(" ")
    .toLowerCase();
  return (
    haystack.includes("@modelcontextprotocol/server-filesystem") ||
    haystack.includes("mcp-server-filesystem")
  );
}

function rewritePathArgForRemote(arg: string, paths: McpPathRewrite): string {
  const workspaceRelative = getRelativePathIfWithin(paths.sourceWorkspacePath, arg);
  if (workspaceRelative !== null && paths.targetWorkspacePath?.trim()) {
    return joinRemotePath(paths.targetWorkspacePath, workspaceRelative);
  }

  const homeRelative = getRelativePathIfWithin(paths.sourceHomeDir, arg);
  if (homeRelative !== null) {
    return joinRemotePath(paths.targetHomeDir, homeRelative);
  }

  return arg;
}

function getRelativePathIfWithin(
  basePath: string | undefined,
  candidatePath: string,
): string | null {
  if (!basePath?.trim()) {
    return null;
  }
  const base = normalizeComparablePath(basePath);
  const candidate = normalizeComparablePath(candidatePath);
  if (!base || !candidate) {
    return null;
  }
  const baseValue = base.caseInsensitive ? base.value.toLowerCase() : base.value;
  const candidateValue = base.caseInsensitive ? candidate.value.toLowerCase() : candidate.value;
  if (candidateValue === baseValue) {
    return "";
  }
  const prefix = baseValue.endsWith("/") ? baseValue : `${baseValue}/`;
  if (!candidateValue.startsWith(prefix)) {
    return null;
  }
  return candidate.value.slice(prefix.length);
}

function normalizeComparablePath(
  rawPath: string,
): { value: string; caseInsensitive: boolean } | null {
  const trimmed = rawPath.trim();
  if (!trimmed) {
    return null;
  }
  const isWindowsPath = /^[a-zA-Z]:[\\/]/u.test(trimmed) || trimmed.startsWith("\\\\");
  const isPosixPath = trimmed.startsWith("/");
  if (!isWindowsPath && !isPosixPath) {
    return null;
  }

  let value = trimmed.replaceAll("\\", "/");
  value = value.replace(/\/+$/u, "");
  if (value === "") {
    value = "/";
  }
  return {
    value,
    caseInsensitive: isWindowsPath,
  };
}

function joinRemotePath(remoteBasePath: string, relativePath: string): string {
  if (!relativePath) {
    return remoteBasePath;
  }
  const segments = relativePath.split(/[\\/]+/u).filter(Boolean);
  // MCP 同步运行在本机进程里，但 remoteWorkspacePath 描述的是远端主机路径。
  // 不能用 process.platform 决定拼接风格，否则 Windows 客户端同步到 Linux/WSL 时会把 /srv/... 写成 \srv\...。
  const normalizedBasePath = remoteBasePath.trim();
  if (normalizedBasePath.startsWith("/")) {
    return posix.join(normalizedBasePath.replaceAll("\\", "/"), ...segments);
  }
  if (/^[a-zA-Z]:[\\/]/u.test(normalizedBasePath) || normalizedBasePath.startsWith("\\\\")) {
    return win32.join(normalizedBasePath, ...segments);
  }
  return posix.join(normalizedBasePath.replaceAll("\\", "/"), ...segments);
}

export function cloneMcpConfig(config: McpServerConfig): McpServerConfig {
  return JSON.parse(JSON.stringify(config)) as McpServerConfig;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
