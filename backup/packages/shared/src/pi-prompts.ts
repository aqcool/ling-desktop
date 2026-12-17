import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

export async function readPiPrompts(root: string, includeDisabled = false) {
  const files = await readdir(root, { withFileTypes: true }).catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return [];
      throw error;
    },
  );
  const prompts = await Promise.all(
    files
      .filter(
        (file) =>
          (file.isFile() || file.isSymbolicLink()) &&
          (file.name.endsWith(".md") || (includeDisabled && file.name.endsWith(".md.disabled"))),
      )
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(async (file) => {
        const path = join(root, file.name);
        // 枚举后可能发生启停重命名，跳过已不存在的文件或断开的链接。
        const content = await readFile(path, "utf8").catch((error: NodeJS.ErrnoException) => {
          if (error.code === "ENOENT") return undefined;
          throw error;
        });
        if (content === undefined) return undefined;
        return {
          path,
          name: file.name.replace(/\.md(?:\.disabled)?$/, ""),
          enabled: file.name.endsWith(".md"),
          content,
          isSymlink: file.isSymbolicLink(),
        };
      }),
  );
  return prompts.filter((prompt) => prompt !== undefined);
}
