import { createSqliteSessionStore } from "@ling/adapters/storage";
import { afterEach, expect, it, vi } from "vitest";
import { getUsageStats } from "../src/ling-protocol/server-operations.js";

afterEach(() => {
  vi.restoreAllMocks();
});

it.each([
  ["7d", "Asia/Shanghai", "2026-12-15T03:45:00+08:00", "2026-12-09T00:00:00+08:00", 7],
  ["30d", "Asia/Shanghai", "2026-12-15T00:00:00+08:00", "2026-11-16T00:00:00+08:00", 30],
  ["7d", "America/New_York", "2027-01-01T23:59:59-05:00", "2026-12-26T00:00:00-05:00", 7],
] as const)("统计 %s 按 %s 当地日期包含今天", async (range, timeZone, now, start, count) => {
  vi.spyOn(Date, "now").mockReturnValue(Date.parse(now));
  const params = { range, timeZone };
  const sessionStore = await createSqliteSessionStore({ dbPath: ":memory:" });
  try {
    const query = vi.spyOn(sessionStore, "queryAppUsage");
    const context = { deps: { sessionStore } } as Parameters<typeof getUsageStats>[0];
    const snapshot = await getUsageStats(context, params);
    expect(query).toHaveBeenCalledWith(
      expect.objectContaining({
        since: Date.parse(start),
        until: Date.parse(now),
      }),
    );
    expect(snapshot.dailyModelUsage).toHaveLength(count);
    expect(snapshot.heatmap.startDate).toBe(start.slice(0, 10));
    expect(snapshot.heatmap.endDate).toBe(now.slice(0, 10));
    await getUsageStats(context, { range: "all", timeZone });
    expect(query).toHaveBeenLastCalledWith(expect.objectContaining({ since: 0 }));
  } finally {
    sessionStore.close();
  }
});
