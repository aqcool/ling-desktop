import { lstat } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import type { DesktopSession } from "./contract.js";

type Turn = Exclude<Parameters<DesktopSession>[0], { compact: true }>;
const sensitive =
  /^(?:\.env(?:\..*)?|\.git|\.pi|\.ling|\.ssh|\.aws|\.gnupg|\.npmrc|\.netrc|\.kube|\.config|node_modules|credentials.*|id_(?:rsa|ed25519|ecdsa).*|.*\.(?:pem|key|p12|pfx))$/i;

async function ordinaryPath(cwd: string, path: unknown, tool: string) {
  // Pi 会展开 @、~ 和 Unicode 空格。路径含歧义时交给用户确认。
  if (
    typeof path !== "string" ||
    !path ||
    /^[@~]/.test(path) ||
    /[^\S ]/u.test(path) ||
    path.split(/[\\/]/).includes("..")
  )
    return false;
  const absolute = resolve(cwd, path);
  const rel = relative(cwd, absolute);
  if (isAbsolute(rel) || rel === ".." || rel.startsWith(".." + sep)) return false;
  if (!rel) return tool === "ls" || tool === "find";
  const parts = rel.split(sep);
  if (parts.some((part) => sensitive.test(part) || /[. ]$|:/.test(part))) return false;
  let current = cwd;
  try {
    for (const part of parts) {
      current = join(current, part);
      const stat = await lstat(current);
      // Pi grep 默认递归并包含隐藏文件，不能只根据目录名判断其内容是否敏感。
      if (tool === "grep" && current === absolute && stat.isDirectory()) return false;
      if (stat.isSymbolicLink() || (!stat.isDirectory() && (!stat.isFile() || stat.nlink > 1)))
        return false;
    }
    return true;
  } catch (error) {
    return tool === "write" && (error as NodeJS.ErrnoException).code === "ENOENT";
  }
}

export async function approvePiTool(
  turn: Turn,
  event: { toolCallId: string; toolName: string; input: Record<string, unknown> },
  providePlan: boolean,
) {
  const { permissionMode: mode, signal } = turn;
  const { toolName: name, toolCallId, input } = event;
  const unrestricted = !mode || mode === "yolo";
  if (!turn.sandbox && unrestricted) return true;
  if ((name === "update_plan" && providePlan) || (name === "subagent" && turn.delegation))
    return true;
  const read = ["read", "ls", "grep", "find"].includes(name);
  const write = name === "write" || name === "edit";
  if (read || (write && (turn.sandbox || mode === "guarded"))) {
    const path = input.path === undefined && read && name !== "read" ? "." : input.path;
    if (await ordinaryPath(turn.cwd, path, name)) {
      if (read || unrestricted || mode === "guarded") return true;
    } else if (turn.sandbox) return false;
  } else if (turn.sandbox && name !== "bash") return false;
  if (unrestricted) return true;
  if (signal.aborted) return false;
  // Pi 扩展抛错不等于拒绝工具。审批中断必须显式返回 block。
  try {
    return await turn.confirm(toolCallId, name, input, "Allow Pi to run " + name + "?", signal);
  } catch {
    return false;
  }
}
