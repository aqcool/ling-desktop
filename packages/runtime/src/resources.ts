import { readFile } from "node:fs/promises";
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
    return JSON.stringify(resourcePaths.parse(JSON.parse(raw.replace(/^\uFEFF/, ""))));
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return undefined;
    throw new Error("Invalid Pi resource settings");
  }
}

export async function desktopSettings(cwd: string, agentDir: string) {
  const projectTrusted = new ProjectTrustStore(agentDir).get(cwd) === true;
  // 只读资源路径，避免加载扩展时顺带安装包或替换桌面已选定的模型、重试与压缩策略。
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
  return { settings, revision: JSON.stringify([projectTrusted, paths]) };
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
