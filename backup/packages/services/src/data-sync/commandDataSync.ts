import { createHash } from "node:crypto";
import { lstat, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import type {
  CommandDataSyncPayload,
  DataSyncImportItem,
  DataSyncImportResultItem,
  DataSyncListItem,
} from "@ling/shared";
import { readPiPrompts } from "@ling/shared/pi-prompts";
import { parseCommand } from "../commands/commandFileParser.js";
import { promptRoot } from "../commands/commandsService.js";
import { pathExists, writeFileAtomically } from "#src/fs/atomicFileUtils.js";
import { checkRemoteSyncDirectoriesWriteAccess } from "#src/remote-sync/remoteSyncWriteAccess.js";
import { resolveUserHomeDir } from "#src/subagents/subagentStorage.js";
import type { IDataSyncCategoryService } from "./contract.js";
import { errorMessage } from "./syncUtils.js";

const COMMAND_EXTENSION = /\.md$/u;
type ResolvedUserCommand =
  Awaited<ReturnType<typeof resolveUserCommands>> extends Map<string, infer T> ? T : never;
const hashContent = (content: Uint8Array) => createHash("sha256").update(content).digest("hex");
const toCommandKey = (relativePath: string) => "/" + relativePath.replace(COMMAND_EXTENSION, "");

async function resolveUserCommands() {
  const files = await readPiPrompts(promptRoot(), true);
  return new Map(
    files.map((file) => {
      const relativePath = file.name + ".md";
      const key = toCommandKey(relativePath);
      return [
        key,
        {
          ...file,
          key,
          name: key,
          relativePath,
          filePath: file.path,
          content: Buffer.from(file.content),
          description: parseCommand(file.content).description,
        },
      ] as const;
    }),
  );
}

/** 校验来自对端的相对路径：只允许普通片段、以 `.md` 结尾，且与 key 一致。 */
function resolvePayloadSegments(relativePath: string, key: string): string[] | null {
  const segments = relativePath.split("/");
  if (
    segments.length !== 1 ||
    segments.some((segment) => !segment || segment.startsWith(".") || /[\\:]/u.test(segment))
  ) {
    return null;
  }
  if (!COMMAND_EXTENSION.test(relativePath) || toCommandKey(relativePath) !== key) return null;
  return segments;
}

type ImportResult = DataSyncImportResultItem;

async function importOne(
  item: DataSyncImportItem,
  payloadItem: CommandDataSyncPayload["items"][number] | undefined,
  current: Map<string, ResolvedUserCommand>,
): Promise<ImportResult> {
  const failed = (error: string) => ({ key: item.key, status: "failed" as const, error });
  if (!payloadItem) return failed("command is missing from the sync payload");
  const segments = resolvePayloadSegments(payloadItem.relativePath, item.key);
  if (!segments) return failed(`invalid command path: ${payloadItem.relativePath}`);
  const content = Buffer.from(payloadItem.content);
  const existing = current.get(item.key);
  try {
    if (item.mode === "createOnly") {
      // 列表加载后目标端出现同 key 命令（任一目录）：不写入，提示刷新后重试。
      if (existing) return { key: item.key, status: "conflict" };
      const targetPath = join(
        promptRoot(),
        segments[0] + (payloadItem.enabled === false ? ".disabled" : ""),
      );
      if (await pathExists(targetPath)) return failed(`target path already exists: ${targetPath}`);
      await mkdir(dirname(targetPath), { recursive: true });
      await writeFileAtomically(targetPath, content);
      return { key: item.key, status: "created" };
    }
    if (!existing || !item.expectedTargetHash) return { key: item.key, status: "conflict" };
    if (existing.isSymlink) return failed(`target command is a symlink: ${existing.filePath}`);
    if (hashContent(existing.content) !== item.expectedTargetHash) {
      return { key: item.key, status: "conflict" };
    }
    const { mode } = await lstat(existing.filePath);
    await writeFileAtomically(existing.filePath, content, mode);
    return { key: item.key, status: "updated" };
  } catch (error) {
    return failed(errorMessage(error));
  }
}

export function createCommandDataSyncMethods(): IDataSyncCategoryService<CommandDataSyncPayload> {
  return {
    async listSyncItems() {
      const commands = await resolveUserCommands();
      const items: DataSyncListItem[] = [...commands.values()].map((command) => ({
        key: command.key,
        name: command.name,
        ...(command.description ? { description: command.description } : {}),
        signature: { fileCount: 1, totalBytes: command.content.byteLength },
        // 单个文件，列表时已读入字节，哈希直接返回。
        contentHash: hashContent(command.content),
        enabled: command.enabled,
        ...(command.isSymlink ? { overwriteBlockedReason: "target-symlink" as const } : {}),
      }));
      return { items, homeDir: resolveUserHomeDir() };
    },

    async getSyncContentHashes(params) {
      const commands = await resolveUserCommands();
      const hashes: Record<string, string> = {};
      for (const key of params.keys) {
        const command = commands.get(key);
        if (command) hashes[key] = hashContent(command.content);
      }
      return { hashes };
    },

    async checkSyncWriteAccess() {
      return await checkRemoteSyncDirectoriesWriteAccess([promptRoot()]);
    },

    async exportSyncItems(params) {
      const commands = await resolveUserCommands();
      return {
        sourceHomeDir: resolveUserHomeDir(),
        items: params.keys.map((key) => {
          const command = commands.get(key);
          if (!command) throw new Error(`command sync item not found: ${key}`);
          return {
            key,
            name: command.name,
            relativePath: command.relativePath,
            content: new Uint8Array(command.content),
            enabled: command.enabled,
          };
        }),
      };
    },

    async importSyncItems(params) {
      const current = await resolveUserCommands();
      const payloadByKey = new Map(params.payload.items.map((item) => [item.key, item]));
      const results: ImportResult[] = [];
      for (const item of params.items) {
        results.push(await importOne(item, payloadByKey.get(item.key), current));
      }
      return { results };
    },
  };
}
