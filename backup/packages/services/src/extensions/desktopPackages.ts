import { z } from "zod";
import { piWebSearchConfigSchema } from "@ling/shared";
import { isBuiltinPluginEnabled, webSearchPackage } from "./builtinPlugins.js";
import { createHash } from "node:crypto";
import { access, constants, readFile, realpath, rm, stat } from "node:fs/promises";
import { delimiter, isAbsolute, join, relative, sep } from "node:path";
import { validateMcpServerConfig } from "@earendil-works/pi-mcp";
import {
  isExtensionEngineCompatible,
  resolvePluginManifest,
  packageOptionsSchema,
  packageIdSchema,
  packageRefSchema,
  packageSaveSchema,
  type DesktopPackage,
  type DesktopPackageChoice,
  type PackageRef,
  type PackageSave,
  type ResolvedPluginManifest,
} from "@ling/shared/extension-host";
import { atomicWritePrivateTextFile, withFileLock } from "@ling/shared/node";
import type { IPiPackagesService, PiInstalledPackage } from "../pi-packages/contract.js";
import { createPackageMcp, type ManagedPackage } from "./packageMcp.js";
import { createPackageSettings } from "./packageSettings.js";

// 只扩大读写设置的范围；外部包的执行、清理与授权接口仍只接受 pi-*。
const settingsId = packageIdSchema.or(z.literal("builtin-web-search"));
const settingsRef = packageRefSchema.extend({ pluginId: settingsId });
const settingsSave = packageSaveSchema.extend({ pluginId: settingsId });

const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const idOf = (source: string) => "pi-" + hash(source);
type Candidate = ManagedPackage & { resolved?: ResolvedPluginManifest };
export interface PackageBackends {
  credentials?: Parameters<typeof createPackageSettings>[0];
  mcp?: Parameters<typeof createPackageMcp>[1];
}
async function executable(command: string) {
  const extensions =
    process.platform === "win32"
      ? ["", ...(process.env.PATHEXT ?? ".EXE;.CMD;.BAT").split(";")]
      : [""];
  for (const dir of (process.env.PATH ?? "").split(delimiter).filter(isAbsolute)) {
    for (const ext of extensions) {
      const path = join(dir, command + ext);
      try {
        await access(path, constants.X_OK);
        if ((await stat(path)).isFile()) return true;
      } catch {
        continue;
      }
    }
  }
  return false;
}

// 仅检查本机 Pi 用户包。发现阶段不 import 任何包代码，Renderer 不能传入路径或清单。
export function createDesktopPackages(
  packages: IPiPackagesService,
  dir: string,
  deps: PackageBackends,
) {
  const approval = (id: string) => join(dir, "enabled", id);
  const locked = <T>(fn: () => Promise<T>) => withFileLock(join(dir, "desktop-packages"), fn);
  const settings = createPackageSettings(deps.credentials);
  const mcp = createPackageMcp(dir, deps.mcp);
  async function installed() {
    return (await packages.listInstalled()).packages.filter((p) => p.scope === "user");
  }
  async function inspect(
    pkg: PiInstalledPackage,
    all: PiInstalledPackage[],
  ): Promise<Candidate | null> {
    if (!pkg.installedPath) return null;
    const pluginId = idOf(pkg.source);
    const info: DesktopPackage = {
      source: pkg.source,
      pluginId,
      enabled: false,
      fingerprint: hash("invalid"),
    };
    try {
      const rootPath = await realpath(pkg.installedPath);
      const raw = await readFile(join(rootPath, "package.json"), "utf8").catch((error) => {
        // Pi 也支持独立脚本，不含 package.json 的来源不应被标为损坏的桌面包。
        if (["ENOENT", "ENOTDIR"].includes(error.code)) return null;
        throw error;
      });
      if (raw === null) return null;
      const json = JSON.parse(raw);
      const version = typeof json?.version === "string" ? json.version : undefined;
      if (json?.ling === undefined) return null;
      const options = packageOptionsSchema.parse(json.ling);
      const manifest = options.desktop;
      if (manifest === undefined && !options.settings && !options.mcpServers) return null;
      const configs: ManagedPackage["configs"] = {};
      info.settings = options.settings ?? [];
      info.servers = Object.entries(options.mcpServers ?? {}).map(([name, s]) => {
        const config = "command" in s ? { ...s, cwd: rootPath } : s;
        if (validateMcpServerConfig(name, config).kind === "invalid")
          throw new Error("Invalid MCP server");
        configs[name] = config;
        return { name, preview: JSON.stringify(config), conflict: false, registered: false };
      });
      info.dependencies = [
        ...(await Promise.all(
          (options.requires?.commands ?? []).map(async (name) => ({
            name,
            ok: await executable(name),
          })),
        )),
        ...Object.entries(options.requires?.plugins ?? {}).map(([name, range]) => ({
          name: name + " " + range,
          ok: all.some(
            (p) =>
              p.source !== pkg.source &&
              p.name === name &&
              p.version &&
              p.installedPath &&
              isExtensionEngineCompatible(range, p.version),
          ),
        })),
      ];
      info.hasEntry = manifest !== undefined;
      let resolved: ResolvedPluginManifest | undefined;
      let rel = "",
        digest = "";
      if (manifest !== undefined) {
        resolved = resolvePluginManifest(
          { pluginId, name: pkg.name, version, rootPath, dataPath: join(dir, "data", pluginId) },
          { status: "ok", manifest },
        );
        const declaration = resolved.declaration;
        if (!declaration?.main) {
          info.problem =
            resolved.entry.extension?.state === "incompatible" ? "incompatible" : "invalid";
          return { info, configs: {} };
        }
        resolved.entry.slotItems = resolved.entry.slotItems.filter(
          ({ target }) => target.kind !== "surface" && target.kind !== "tool",
        );
        declaration.slotItems = resolved.entry.slotItems.map((item) =>
          item.id.slice(pluginId.length + 1),
        );
        info.slots = [...new Set(resolved.entry.slotItems.map((i) => i.slot))];
        info.grants =
          resolved.entry.extension?.state === "ok" ? resolved.entry.extension.grants : [];
        const entry = await realpath(join(rootPath, declaration.main));
        rel = relative(rootPath, entry);
        if (
          !rel ||
          isAbsolute(rel) ||
          rel === ".." ||
          rel.startsWith(".." + sep) ||
          !(await stat(entry)).isFile()
        )
          throw new Error("Invalid entry");
        digest = createHash("sha256")
          .update(await readFile(entry))
          .digest("hex");
        declaration.mainDigest = digest;
      }
      // 之前的桌面同意不包含 MCP 命令，不能据此启动新的服务。
      const scope = [rootPath, version, options, rel, digest];
      if (info.servers.length) scope.push("bundled-mcp");
      info.fingerprint = hash(JSON.stringify(scope));
      if (resolved?.declaration) resolved.declaration.fingerprint = info.fingerprint;
      const saved = await readFile(approval(pluginId), "utf8").catch(() => null);
      if (info.dependencies.some((d) => !d.ok)) info.problem = "dependencies";
      else if (saved && saved !== info.fingerprint) info.problem = "changed";
      info.approved = saved === info.fingerprint;
      info.packageEnabled = pkg.enabled;
      info.enabled = !info.problem && info.approved && pkg.enabled;
      return { info, resolved, configs };
    } catch {
      return {
        info: {
          source: pkg.source,
          pluginId,
          fingerprint: hash("invalid"),
          enabled: false,
          problem: "invalid",
        },
        configs: {},
      };
    }
  }
  function verify(entry: Candidate | null | undefined, ref: PackageRef) {
    if (
      !entry ||
      entry.info.fingerprint !== ref.fingerprint ||
      ["invalid", "incompatible"].includes(entry.info.problem ?? "")
    )
      throw new Error("Desktop package changed. Refresh and try again.");
    return entry;
  }
  async function current(ref: PackageRef) {
    const all = await installed();
    const pkg = all.find((p) => idOf(p.source) === ref.pluginId);
    return verify(pkg && (await inspect(pkg, all)), ref);
  }
  async function settingsInfo(ref: PackageRef) {
    if (ref.pluginId !== "builtin-web-search") return (await current(ref)).info;
    if (
      ref.fingerprint !== webSearchPackage.fingerprint ||
      !(await isBuiltinPluginEnabled(dir, "builtin-web-search"))
    )
      throw new Error("Web search disabled or changed");
    return webSearchPackage;
  }
  return {
    read: (choice?: DesktopPackageChoice) =>
      locked(async () => {
        const all = await installed();
        const entries = (await Promise.all(all.map((pkg) => inspect(pkg, all)))).filter(
          (x): x is Candidate => !!x,
        );
        if (choice) {
          const { info } = verify(
            entries.find((e) => e.info.pluginId === choice.pluginId),
            choice,
          );
          if (choice.enabled) {
            if (info.problem === "dependencies") throw new Error("Desktop activation blocked");
            if (!info.approved)
              await atomicWritePrivateTextFile(approval(info.pluginId), info.fingerprint);
            info.approved = true;
            delete info.problem;
          }
          if (info.packageEnabled !== choice.enabled) {
            await packages.setPackageEnabled({
              scope: "user",
              source: info.source,
              enabled: choice.enabled,
            });
            info.packageEnabled = choice.enabled;
          }
          info.enabled = choice.enabled;
        }
        let mcpError = false;
        try {
          await mcp.reconcile(entries, choice?.enabled ? choice.pluginId : undefined);
        } catch {
          mcpError = true;
        }
        return {
          mcpError,
          available: entries.map((e) => e.info),
          active: entries.flatMap((e) => (e.info.enabled && e.resolved ? [e.resolved] : [])),
        };
      }),
    forget: (source: string) =>
      locked(async () => {
        const id = idOf(source);
        await rm(approval(id), { force: true });
        return id;
      }),
    async get(input: PackageRef) {
      return settings.get(await settingsInfo(settingsRef.parse(input)));
    },
    save: (input: PackageSave) =>
      locked(async () => {
        const parsed = settingsSave.parse(input);
        const info = await settingsInfo(parsed);
        if (parsed.pluginId === "builtin-web-search" && parsed.values.exaApiKey) {
          piWebSearchConfigSchema.shape.exaApiKey.parse(parsed.values.exaApiKey);
        }
        return settings.save(info, parsed);
      }),
    async configuration(ref: PackageRef) {
      const { info } = await current(ref);
      if (!info.enabled) throw new Error("Plugin disabled");
      return settings.configuration(info);
    },
    async checkRetry(input: PackageRef) {
      const { info } = await current(packageRefSchema.parse(input));
      if (!info.enabled) throw new Error("Plugin disabled");
    },
    clear: (id: string) =>
      locked(async () => {
        packageIdSchema.parse(id);
        if ((await installed()).some((p) => idOf(p.source) === id))
          throw new Error("Plugin still installed");
        await settings.clear(id);
        await rm(join(dir, "data", id), { recursive: true, force: true });
      }),
  };
}
