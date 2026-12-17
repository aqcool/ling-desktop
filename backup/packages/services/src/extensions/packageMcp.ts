import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { atomicWritePrivateTextFile } from "@ling/shared/node";
import type { DesktopPackage } from "@ling/shared/extension-host";
import type { IMcpSyncService } from "../mcp-sync/mcpSync.js";

export type ManagedPackage = {
  info: DesktopPackage;
  configs: Record<string, Record<string, unknown>>;
};
type Receipt = { pluginId: string; fingerprint: string; digest: string };
const digest = (c: unknown) => createHash("sha256").update(JSON.stringify(c)).digest("hex");
const user = { scope: "user" } as const;

// 与桌面同意记录共用跨窗口锁。只对比登记时的摘要，删除时再由 Pi 做一次条件写入。
export function createPackageMcp(
  dir: string,
  mcp?: Pick<IMcpSyncService, "readPiMcp" | "updatePiMcp">,
) {
  const file = join(dir, "managed-mcp.json");
  async function read() {
    const raw = await readFile(file, "utf8").catch((e) => {
      if (e.code === "ENOENT") return "[]";
      throw e;
    });
    return new Map<string, Receipt>(JSON.parse(raw));
  }
  const write = (rows: Map<string, Receipt>) =>
    atomicWritePrivateTextFile(file, JSON.stringify([...rows]));
  async function reconcile(entries: ManagedPackage[], enabling?: string) {
    const rows = await read();
    if (!mcp || (!rows.size && !entries.some((e) => e.info.servers?.length))) return;
    const { servers } = await mcp.readPiMcp(user);
    let dirty = false;
    for (const [name, r] of rows) {
      const expected = servers[name];
      // 用户编辑或删除后放弃托管，刷新不能把个人配置改回去。
      if (expected && digest(expected) === r.digest) {
        const active = entries.some(
          ({ info, configs }) =>
            info.enabled &&
            info.pluginId === r.pluginId &&
            info.fingerprint === r.fingerprint &&
            Object.hasOwn(configs, name) &&
            digest(configs[name]) === r.digest,
        );
        if (active) continue;
        await mcp.updatePiMcp(user, { action: "delete", name, expected });
        delete servers[name];
      }
      rows.delete(name);
      dirty = true;
    }
    if (dirty) await write(rows);
    // 仅在用户明确启用时接入，Pi 在写入时再次检查同名配置。
    const entry = entries.find(({ info }) => info.pluginId === enabling && info.enabled);
    if (entry) {
      const { pluginId, fingerprint } = entry.info;
      for (const [name, config] of Object.entries(entry.configs)) {
        if (Object.hasOwn(servers, name)) continue;
        const saved = await mcp.updatePiMcp(user, { action: "save", name, config });
        const actual = saved.servers[name];
        if (!actual || digest(actual) !== digest(config))
          throw new Error("MCP configuration changed");
        rows.set(name, { pluginId, fingerprint, digest: digest(actual) });
        try {
          await write(rows);
        } catch (error) {
          await mcp.updatePiMcp(user, { action: "delete", name, expected: actual });
          throw error;
        }
        servers[name] = actual;
      }
    }
    for (const { info } of entries)
      for (const s of info.servers ?? []) {
        s.registered = rows.get(s.name)?.pluginId === info.pluginId;
        s.conflict = Object.hasOwn(servers, s.name) && !s.registered;
      }
  }
  return { reconcile };
}
