import { resolvePiSkills } from "./skills.js";
import { readPiPrompts } from "@ling/shared/pi-prompts";
import { isPiPackageEnabled, PI_HOOK_FILE, piHookFileSchema } from "@ling/shared/pi-resources";
import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import {
  ProjectTrustStore,
  CONFIG_DIR_NAME,
  SettingsManager,
  type DefaultResourceLoader,
} from "@earendil-works/pi-coding-agent";
const packageEntrySchema = z.union([
  z.string(),
  z.object({
    source: z.string(),
    // 丢弃 autoload 会令 Pi 在下一轮重新加载已停用包。
    autoload: z.boolean().optional(),
    extensions: z.array(z.string()).optional(),
    skills: z.array(z.string()).optional(),
    prompts: z.array(z.string()).optional(),
    themes: z.array(z.string()).optional(),
  }),
]);

const resourcePaths = z.object({
  packages: z.array(packageEntrySchema).optional(),
  extensions: z.array(z.string()).optional(),
  skills: z.array(z.string()).optional(),
  prompts: z.array(z.string()).optional(),
  themes: z.array(z.string()).optional(),
  // 由 Pi 读取重试策略和默认值，过滤资源设置时不能再丢弃 retry。
  retry: z.unknown().optional(),
  compaction: z
    .object({
      enabled: z.boolean().optional(),
      reserveTokens: z.number().int().positive().optional(),
      keepRecentTokens: z.number().int().positive().optional(),
    })
    .optional(),
});

async function localPaths(dir: string) {
  try {
    const raw = await readFile(join(dir, "settings.json"), "utf8");
    const paths = resourcePaths.parse(JSON.parse(raw.replace(/^\uFEFF/, "")));
    // Pi 直接加载单文件脚本，绕过包过滤。仅跳过完全停用的包，保留用户显式选择的资源。
    paths.packages = paths.packages?.filter(isPiPackageEnabled);
    return JSON.stringify(paths);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return undefined;
    throw new Error("Invalid Pi resource settings");
  }
}

async function mcpRevision(dir: string) {
  try {
    return createHash("sha256")
      .update(await readFile(join(dir, "mcp.json")))
      .digest("hex");
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return undefined;
    throw new Error("Cannot read Pi MCP configuration");
  }
}

async function managedResources(dir: string, skipHooks: boolean) {
  const [mcp, prompts, config] = await Promise.all([
    mcpRevision(dir),
    readPiPrompts(join(dir, "prompts")),
    skipHooks
      ? undefined
      : readFile(join(dir, PI_HOOK_FILE), "utf8").catch((error: NodeJS.ErrnoException) => {
          if (error.code === "ENOENT") return undefined;
          throw error;
        }),
  ]);
  try {
    const hooks =
      config === undefined
        ? []
        : piHookFileSchema.parse(JSON.parse(config)).hooks.filter((hook) => hook.enabled);
    return { mcp, prompts, hooks };
  } catch {
    // JSON 解析错误可能包含命令参数，避免把配置内容写入日志。
    throw new Error("Invalid Pi desktop-hooks.json");
  }
}
export async function desktopSettings(
  cwd: string,
  agentDir: string,
  skipHooks = false,
  child = false,
) {
  const projectTrusted = new ProjectTrustStore(agentDir).get(cwd) === true;
  // 只读资源路径，避免加载扩展时顺带安装包或替换桌面已选定的模型。
  const paths = {
    global: await localPaths(agentDir),
    project: projectTrusted ? await localPaths(join(cwd, CONFIG_DIR_NAME)) : undefined,
  };
  const settings = SettingsManager.fromStorage(
    {
      withLock(scope, fn) {
        fn(paths[scope]);
      },
    },
    { projectTrusted },
  );
  // Pi 会缓存模板和扩展。只比较 settings.json 会使编辑后的命令继续执行旧内容。
  const resources = await Promise.all(
    [agentDir, ...(projectTrusted ? [join(cwd, CONFIG_DIR_NAME)] : [])].map((dir) =>
      managedResources(dir, skipHooks),
    ),
  );
  // Pi 缓存技能目录，目录变化或同名技能切换后需要重建会话资源。
  const skills = child ? [] : (await resolvePiSkills(cwd, agentDir, settings)).skills;
  // Pi 在会话内缓存模型和授权。配置变更后重新绑定，否则同一会话会继续请求旧地址。
  const modelFiles = await Promise.all(
    ["models.json", "auth.json", "models-store.json"].map(async (file) => {
      const info = await stat(join(agentDir, file), { bigint: true }).catch(
        (e: NodeJS.ErrnoException) => {
          if (e.code !== "ENOENT") throw e;
          return undefined;
        },
      );
      return info && [info.ino, info.mtimeNs, info.size].join("/");
    }),
  );
  const revision = createHash("sha256")
    .update(JSON.stringify([projectTrusted, paths, resources, skills, modelFiles]))
    .digest("hex");
  return { settings, revision, hooks: resources.flatMap((r) => r.hooks) };
}

export function validateTools(loader: DefaultResourceLoader) {
  const { extensions, errors } = loader.getExtensions();
  if (errors.length) throw new Error("Pi extension load failed: " + errors[0]!.path);
  const names = new Set(["read", "ls", "grep", "find", "bash", "edit", "write", "powershell"]);
  for (const extension of extensions) {
    for (const name of extension.commands.keys())
      if (name.startsWith("skill:")) throw new Error("Reserved Pi command name");
    for (const name of extension.tools.keys()) {
      if (!/^[a-zA-Z0-9_-]{1,64}$/.test(name)) throw new Error("Invalid Pi tool name");
      const key = name.toLowerCase();
      if (names.has(key)) throw new Error("Duplicate Pi tool: " + name);
      names.add(key);
    }
  }
}
