import type {
  ApiClient,
  AppUsageRequest,
  AppUsageSnapshot,
  CodingPlanRegularTpsRequest,
  CodingPlanResetOpportunityRequest,
  CodingPlanResetOpportunityResult,
  CodingPlanResetScopeRequest,
  CodingPlanResetStatusSnapshot,
  CodingPlanResetUseRequest,
  CodingPlanResetUseResult,
  CodingPlanUsageRequest,
  CodingPlanUsageSnapshot,
  UsageEntitlementRequest,
  UsageEntitlementSnapshot,
  UsageStatsRequest,
  UsageStatsSnapshot,
} from "@ling/shared";
import type { OAuthAccountMaterial } from "#src/oauth/repo/oauthCredentialRepo.js";
import type { IAccountRequestAuthService } from "../model-provider/accountRequestAuthService.js";
import type { ILingAgentService } from "../ling-agent/lingAgent.js";
import type { IUsageStatsService } from "./usageStats.js";

interface UsageStatsServiceDependencies {
  apiClient: ApiClient;
  loadOAuthAccountMaterial(family: "zai" | "bigmodel"): Promise<OAuthAccountMaterial | null>;
  accountRequestAuthService: Pick<
    IAccountRequestAuthService,
    "resolveAccessCurrent" | "resolveCurrent"
  >;
  resolveApiAuthorization?: (request: unknown) => Promise<unknown>;
  env?: NodeJS.ProcessEnv;
  /** App Usage 经 Ling Protocol 读取 agent 数据库真实统计。 */
  lingAgentService: Pick<ILingAgentService, "getAppUsageStats">;
}

const retiredQuota = async (): Promise<never> => {
  throw new Error("BigModel/Z.ai quota service has been retired.");
};

/** 仅保留本地 App Usage 统计；智谱商业配额/重置/监控接口已退役。 */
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
    getCodingPlanUsageSnapshot: (_request: CodingPlanUsageRequest): Promise<CodingPlanUsageSnapshot> =>
      retiredQuota(),
    getCodingPlanRegularTps: async (_request: CodingPlanRegularTpsRequest) => undefined,
    getCodingPlanResetStatus: (
      _request: CodingPlanResetScopeRequest,
    ): Promise<CodingPlanResetStatusSnapshot> => retiredQuota(),
    requestCodingPlanResetOpportunity: (
      _request: CodingPlanResetOpportunityRequest,
    ): Promise<CodingPlanResetOpportunityResult> => retiredQuota(),
    useCodingPlanReset: (_request: CodingPlanResetUseRequest): Promise<CodingPlanResetUseResult> =>
      retiredQuota(),
    markCodingPlanResetHistoryRead: async (_request: CodingPlanResetScopeRequest) => {},
    getSnapshot: (_request: UsageStatsRequest): Promise<UsageStatsSnapshot> => retiredQuota(),
    getEntitlementSnapshot: async (
      _request?: UsageEntitlementRequest,
    ): Promise<UsageEntitlementSnapshot> =>
      ({ status: "unauthenticated", fetchedAt: Date.now() }) as unknown as UsageEntitlementSnapshot,
  };
}
