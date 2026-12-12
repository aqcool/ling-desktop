import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { userInfo } from "node:os";
import { piMessages } from "./pi-history.js";
import { z } from "zod";
import { seedProviderReadinessHistoryFixture } from "#e2e/helpers/provider-readiness-history-fixture";

export const SIDEBAR_RICH_SESSION_ID = "sess_e2e_sidebar_rich_content";
const snapshotSchema = z
  .array(
    z.object({
      info: z.looseObject({ id: z.string(), role: z.string() }),
      parts: z.array(z.looseObject({ id: z.string() })),
    }),
  )
  .min(4);

/** 只向尚未启动 Host 的隔离 HOME 播种；真实会话正文只读且不进入运行报告。 */
export async function seedSidebarRichContentFixture(options: {
  cliEntryPoint: string;
  e2eHomeDir: string;
  workspacePath: string;
}) {
  if (resolve(options.e2eHomeDir) === resolve(userInfo().homedir)) {
    throw new Error("侧栏性能夹具必须使用隔离 HOME");
  }
  const syntheticText = Array.from(
    { length: 7 },
    (_, index) =>
      `### Section ${index + 1}\n\n${"A long conversation with responsive paragraphs. 中文段落随侧栏宽度重新换行。".repeat(12)}\n\n| Item | Description | Status |\n| --- | --- | --- |\n${Array.from({ length: 24 }, (_, row) => `| ${index}-${row} | A detailed value for a wide Markdown table, with retained horizontal scrolling | completed |`).join("\n")}`,
  ).join("\n\n");
  await seedProviderReadinessHistoryFixture({
    ...options,
    history: {
      sessionId: SIDEBAR_RICH_SESSION_ID,
      title: "E2E_SIDEBAR_RICH_CONTENT",
      userText: "E2E_SIDEBAR_RICH_CONTENT Inspect this completed conversation.",
      assistantText: syntheticText,
      modelId: "missing-model",
      runtimeProviderId: "missing-provider",
      taskProviderId: "glm",
      assistantInputTokens: 100,
      assistantOutputTokens: 100,
    },
  });
  const source = process.env.LING_SIDEBAR_HISTORY_SNAPSHOT;
  let metadata = { source: "synthetic", sha256: "", messages: 2, parts: 2 };
  if (source) {
    const bytes = await readFile(source);
    const snapshot = snapshotSchema.parse(JSON.parse(bytes.toString("utf8")));
    await piMessages(
      join(options.e2eHomeDir, ".ling/cli/db/catalog.sqlite"),
      SIDEBAR_RICH_SESSION_ID,
      snapshot,
      true,
    );
    metadata = {
      source: "recorded-session",
      sha256: createHash("sha256").update(bytes).digest("hex"),
      messages: snapshot.length,
      parts: snapshot.reduce((n, row) => n + row.parts.length, 0),
    };
  }
  await writeFile(
    join(options.e2eHomeDir, "sidebar-rich-fixture.json"),
    JSON.stringify(metadata, null, 2),
  );
}
