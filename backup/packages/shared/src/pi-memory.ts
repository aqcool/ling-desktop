import { createHash, randomUUID } from "node:crypto";
import { link, lstat, mkdir, open, readdir, unlink, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { z } from "zod";

const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const scopeId = z.string().regex(/^(global|[a-f0-9]{64})$/);
const scopeSchema = z.object({ scope: scopeId, label: z.string().min(1).max(256) });
const keySchema = z.object({ scope: scopeId, id: z.string().regex(/^[a-f0-9]{64}$/) });
const entrySchema = scopeSchema.extend({
  id: keySchema.shape.id,
  text: z.string().trim().min(1).max(500),
  updatedAt: z.number().int().nonnegative(),
});
export type PiMemoryEntry = z.infer<typeof entrySchema>;
export type PiMemoryScope = z.infer<typeof scopeSchema>;
export const globalMemory = { scope: "global", label: "global" };
export function projectMemory(path: string, identity?: string | null): PiMemoryScope {
  const key = identity?.trim() || path;
  if (!key) throw new Error("Missing memory workspace");
  return { scope: digest(key), label: basename(path) || path };
}
export function isSensitiveMemory(text: string) {
  return /(?:api[ _-]?key|access[ _-]?token|token\s*[:=]|password|passwd|private[ _-]?key|secret|authorization|bearer\s|密钥|密码|口令|令牌|sk-[\w-]{10,}|gh[pousr]_[\w-]+|[\w+/=-]{40,})/iu.test(
    text,
  );
}
const missing = (error: unknown) => (error as NodeJS.ErrnoException)?.code === "ENOENT";

// 每项单独发布，多个窗口和运行时不必共同改写一份索引。
export function piMemoryStore(agentDir: string) {
  const root = join(agentDir, "desktop-memory");
  const file = (scope: string, id: string) => join(root, scope + "." + id + ".json");
  async function exists() {
    try {
      const stat = await lstat(root);
      if (!stat.isDirectory()) throw new Error("Invalid memory directory");
      return true;
    } catch (error) {
      if (missing(error)) return false;
      throw error;
    }
  }
  async function read(scope: string, id: string) {
    const path = file(scope, id);
    try {
      const stat = await lstat(path);
      if (!stat.isFile() || stat.size > 8192) return;
      const handle = await open(path, "r");
      try {
        const opened = await handle.stat();
        if (!opened.isFile() || opened.dev !== stat.dev || opened.ino !== stat.ino) return;
        const item = entrySchema.safeParse(JSON.parse(await handle.readFile("utf8")));
        if (
          item.success &&
          item.data.scope === scope &&
          item.data.id === id &&
          digest(item.data.text) === id
        )
          return item.data;
      } finally {
        await handle.close();
      }
    } catch (error) {
      if (!missing(error) && !(error instanceof SyntaxError)) throw error;
    }
  }
  async function projectFiles(
    project: { workspacePath: string; workspaceIdentity?: string },
    remove: boolean,
  ) {
    const scope = projectMemory(project.workspacePath, project.workspaceIdentity).scope;
    if (!(await exists())) return 0;
    let bytes = 0;
    for (const name of await readdir(root)) {
      if (!name.startsWith(scope + ".") || !/^([a-f0-9]{64})\.([a-f0-9]{64})\.json$/.test(name))
        continue;
      const path = join(root, name);
      try {
        const stat = await lstat(path);
        if (!stat.isFile()) continue;
        if (remove) await unlink(path);
        bytes += stat.size;
      } catch (error) {
        if (!missing(error)) throw error;
      }
    }
    return bytes;
  }
  type Project = Parameters<typeof projectFiles>[0];
  return {
    measureMemory: (project: Project) => projectFiles(project, false),
    removeMemory: (project: Project) => projectFiles(project, true),
    async list(scopes?: string[]) {
      if (!(await exists())) return [];
      const entries: PiMemoryEntry[] = [];
      for (const name of await readdir(root)) {
        const match = /^(global|[a-f0-9]{64})\.([a-f0-9]{64})\.json$/.exec(name);
        if (!match?.[1] || !match[2] || (scopes && !scopes.includes(match[1]))) continue;
        const entry = await read(match[1], match[2]);
        if (entry) entries.push(entry);
      }
      return entries.sort((a, b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id));
    },
    async add(target: PiMemoryScope, raw: string) {
      const text = z.string().trim().min(1).max(500).parse(raw);
      if (isSensitiveMemory(text)) throw new Error("Sensitive memory");
      const { scope, label } = scopeSchema.parse(target);
      const id = digest(text);
      if (!(await exists())) {
        await mkdir(root, { recursive: true, mode: 0o700 });
        await exists();
      }
      const temp = join(root, randomUUID() + ".tmp");
      try {
        await writeFile(temp, JSON.stringify({ scope, label, id, text, updatedAt: Date.now() }), {
          flag: "wx",
          mode: 0o600,
        });
        // 只发布完整记录，不覆盖并发写入的同一条。
        try {
          await link(temp, file(scope, id));
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
        }
      } finally {
        await unlink(temp).catch((error) => {
          if (!missing(error)) throw error;
        });
      }
    },
    async remove(key: Pick<PiMemoryEntry, "scope" | "id">) {
      const { scope, id } = keySchema.parse(key);
      if (await exists())
        await unlink(file(scope, id)).catch((error) => {
          if (!missing(error)) throw error;
        });
    },
  };
}
