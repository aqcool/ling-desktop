import { isAbsolute } from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { importZCodeSession } from "./import-session.js";

export default function zcodeSessionMigration(pi: ExtensionAPI): void {
  pi.registerCommand("import-zcode-session", {
    description: "Import a legacy ZCode session into the current Pi workspace",
    handler: async (args, ctx) => {
      const [, sessionId, dbPath] = /^(\S+)(?:\s+(.+))?$/.exec(args.trim()) ?? [];
      if (!sessionId || (dbPath && !isAbsolute(dbPath))) {
        ctx.ui.notify(
          "Usage: /import-zcode-session <session-id> [absolute database path]",
          "error",
        );
        return;
      }
      try {
        await ctx.waitForIdle();
        const result = await importZCodeSession({
          cwd: ctx.cwd,
          sessionDir: ctx.sessionManager.getSessionDir(),
          sessionId,
          dbPath,
        });
        ctx.ui.notify(
          result.status === "imported"
            ? "ZCode session imported."
            : "ZCode session already imported.",
          "info",
        );
        await ctx.switchSession(result.path);
      } catch (error) {
        ctx.ui.notify(error instanceof Error ? error.message : String(error), "error");
      }
    },
  });
}
