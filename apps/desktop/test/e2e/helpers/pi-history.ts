import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";

interface HistoryRow {
  info: Record<string, unknown> & { id: string; role: string };
  parts: (Record<string, unknown> & { id: string })[];
}

// WDIO 不加载 Runtime 的模块图。由隔离进程通过公开存储端口操作测试会话。
export function piMessages(
  dbPath: string,
  sessionID: string,
  messages?: HistoryRow[],
  replace = false,
): Promise<HistoryRow[]> {
  const helper = fileURLToPath(
    new URL(
      "../../../../../packages/runtime/workspace/tests/helpers/pi-history-fixture.ts",
      import.meta.url,
    ),
  );
  return new Promise((resolve, reject) => {
    const proc = execFile(
      process.execPath,
      [
        "--conditions=ling-source",
        "--import",
        import.meta.resolve("tsx"),
        helper,
        dbPath,
        sessionID,
      ],
      { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
      (error, stdout) => {
        if (error) return reject(error);
        try {
          resolve(JSON.parse(stdout));
        } catch (err) {
          reject(err);
        }
      },
    );
    proc.stdin?.on("error", reject);
    proc.stdin?.end(JSON.stringify({ messages, replace }));
  });
}

export function seedPiUserMessage(path: string, sessionID: string, created: number, text: string) {
  return piMessages(path, sessionID, [
    {
      info: { id: `${sessionID}_message`, role: "user", time: { created }, agent: "build" },
      parts: [{ id: `${sessionID}_part`, type: "text", text }],
    },
  ]);
}
