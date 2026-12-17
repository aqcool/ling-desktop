import { createHash } from "node:crypto";
import { join } from "node:path";
import { CONFIG_DIR_NAME, getAgentDir, ProjectTrustStore } from "@earendil-works/pi-coding-agent";
import {
  PI_HOOK_FILE,
  piHookFileSchema,
  piHookSchema,
  type PiHook,
} from "@ling/shared/pi-resources";
import {
  readJsonObjectFileForUpdate,
  updateJsonObjectFile,
  withAtomicFileLock,
} from "../fs/atomicFileUtils.js";
import type { IHooksService } from "./hooks.js";

export const hookPath = (workspacePath?: string) =>
  join(workspacePath ? join(workspacePath, CONFIG_DIR_NAME) : getAgentDir(), PI_HOOK_FILE);
const revision = (hooks: PiHook[]) =>
  createHash("sha256").update(JSON.stringify(hooks)).digest("hex");
function parseFile(file: Record<string, unknown>) {
  return piHookFileSchema.parse({ hooks: [], ...file });
}
export async function readPiHooks(path: string) {
  return parseFile(await readJsonObjectFileForUpdate(path)).hooks;
}
export async function updatePiHooks(path: string, update: (rows: PiHook[]) => PiHook[]) {
  await withAtomicFileLock(path, () =>
    updateJsonObjectFile(path, (file) => {
      const parsed = parseFile(file);
      return piHookFileSchema.parse({ ...parsed, hooks: update(parsed.hooks) });
    }),
  );
}

export function createHooksService(): IHooksService {
  return {
    async loadHooks({ scope = "user", workspacePath }) {
      const project = scope === "project";
      if (project && !workspacePath) throw new Error("Missing Pi project path");
      const path = hookPath(project ? workspacePath : undefined);
      const rows = await readPiHooks(path);
      return {
        revision: revision(rows),
        trusted: !project || new ProjectTrustStore(getAgentDir()).get(workspacePath) === true,
        hooks: rows.map((row) => ({
          ...row,
          location: {
            source: "pi",
            scope,
            directoryPath: path,
            ...(project ? { projectPath: workspacePath } : {}),
          },
        })),
      };
    },
    async saveHooks({ scope = "user", workspacePath, hooks, revision: expected }) {
      if (scope === "project" && !workspacePath) throw new Error("Missing Pi project path");
      await updatePiHooks(hookPath(scope === "project" ? workspacePath : undefined), (rows) => {
        if (revision(rows) !== expected)
          throw new Error("Pi hooks changed. Refresh before saving.");
        return hooks.map((row) => {
          if (row.location?.scope !== scope) throw new Error("Pi hook scope mismatch");
          return piHookSchema.parse(row);
        });
      });
    },
  };
}
