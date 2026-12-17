import type { AppUsageRequest, AppUsageSnapshot } from "@ling/shared";
import type { ILingAgentService } from "../ling-agent/lingAgent.js";
import type { IUsageStatsService } from "./usageStats.js";

interface UsageStatsServiceDependencies {
  /** App Usage 经 Ling Protocol 读取 agent 数据库真实统计。 */
  lingAgentService: Pick<ILingAgentService, "getAppUsageStats">;
}

export function createUsageStatsService(
  dependencies: UsageStatsServiceDependencies,
): IUsageStatsService {
  return {
    async getAppUsageSnapshot(request: AppUsageRequest): Promise<AppUsageSnapshot> {
      return dependencies.lingAgentService.getAppUsageStats({
        range: request.range,
        timeZone: request.timeZone,
      });
    },
  };
}
