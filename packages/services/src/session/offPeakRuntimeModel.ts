/* eslint-disable max-lines -- Coding Plan 凭证解析与支持判断 共用同一组契约，拆散会让双凭证/Team 身份边界更难追踪。 */
/* Highspeed 使用当前 Coding Plan 账号解析请求凭据。 */
import {
  resolveOffPeakProviderId,
  type OffPeakCodingPlanKind,
  type OffPeakCodingPlanSupport,
  type OffPeakCodingPlanUnsupportedReason,
  type ZCodeAccountAccess,
} from "@zcode/shared";
import { AccountRequestCredentialUnavailableError } from "../model-provider/accountProviderRequestAuthService.js";
import type { IAccountRequestAuthService } from "../model-provider/accountRequestAuthService.js";
import {
  isSameOAuthAccountMaterial,
  type OAuthAccountMaterial,
} from "#src/oauth/repo/oauthCredentialRepo.js";

/** 仅用于确定性配置错误；host 据类型输出 permanent，禁止依赖错误文本分流。 */
export class OffPeakPermanentDispatchError extends Error {
  readonly failureKind = "permanent" as const;

  constructor(message: string) {
    super(message);
    this.name = "OffPeakPermanentDispatchError";
  }
}

/** 双凭证解析失败的类型化错误（UI 可据此提示登录/配置 coding plan）。 */
export class OffPeakCredentialsUnavailableError extends OffPeakPermanentDispatchError {
  constructor(readonly missing: "jwt" | "codingPlanApiKey") {
    super(
      missing === "jwt"
        ? "off-peak requires zcode login (jwt missing)"
        : "off-peak requires a coding plan provider api key",
    );
    this.name = "OffPeakCredentialsUnavailableError";
  }
}

/** 当前 provider family / selected connection 不属于 Off-Peak 支持矩阵。 */
export class OffPeakCodingPlanUnavailableError extends OffPeakPermanentDispatchError {
  constructor(readonly reason: OffPeakCodingPlanUnsupportedReason) {
    super(`off-peak selected coding plan unavailable: ${reason}`);
    this.name = "OffPeakCodingPlanUnavailableError";
  }
}

export interface OffPeakCredentialSnapshot {
  jwt: string;
  codingPlanApiKey: string;
  /** 同一主会话的业务 JWT，仅供使用双 JWT 契约的内部调用方。 */
  codingPlanAuthorization: string;
  accountScope?: string;
  zcodeUserId?: string;
  kind: OffPeakCodingPlanKind;
  providerFamily: "zai" | "bigmodel";
  providerId: string;
  /** BigModel Team 组织/项目身份；仅两者同时存在时才允许进入请求头。 */
  organizationId?: string;
  projectId?: string;
  /** 仅供进程内 mock 代理真实选中 Coding Plan 上游；不会过 RPC 或持久化。 */
  providerBaseURL?: string;
}

interface OffPeakCredentialResolverDeps {
  loadOAuthAccountMaterial(family: "zai" | "bigmodel"): Promise<OAuthAccountMaterial | null>;
  getRegistryRevision(): number | null;
  accountRequestAuthService: IAccountRequestAuthService;
  resolveAccountProvider(): Promise<{
    readonly providerId: string;
    readonly access: ZCodeAccountAccess;
    readonly baseURL?: string;
  } | null>;
  env?: NodeJS.ProcessEnv;
}

type SelectedOffPeakCodingPlan = Pick<
  OffPeakCredentialSnapshot,
  "kind" | "providerFamily" | "providerId" | "organizationId" | "projectId"
>;

function resolveSelectedOffPeakCodingPlan(
  provider: Awaited<ReturnType<OffPeakCredentialResolverDeps["resolveAccountProvider"]>>,
): SelectedOffPeakCodingPlan {
  if (!provider) {
    throw new OffPeakCodingPlanUnavailableError("connection_unavailable");
  }
  const { access, providerId } = provider;
  if (access.planKind === "start-plan") {
    throw new OffPeakCodingPlanUnavailableError("start_plan_not_supported");
  }
  if (access.planKind === "individual-coding-plan") {
    return {
      kind: access.family === "zai" ? "zai-personal" : "bigmodel-personal",
      providerFamily: access.family,
      providerId,
    };
  }
  if (access.planKind !== "team-coding-plan") {
    throw new OffPeakCodingPlanUnavailableError("connection_unavailable");
  }
  return {
    kind: access.family === "zai" ? "zai-team" : "bigmodel-team",
    providerFamily: access.family,
    providerId,
    organizationId: access.organizationId,
    projectId: access.projectId,
  };
}

function createOffPeakSelectionFingerprint(
  provider: Awaited<ReturnType<OffPeakCredentialResolverDeps["resolveAccountProvider"]>>,
): string {
  return JSON.stringify(provider ?? null);
}

/**
 * 解析当前 selected connection 的 Off-Peak 双凭证。
 *
 * 派发凭据必须与 UI 选中的 Coding Plan 保持一致，避免 ZAI/Team 任务误用个人 BigModel key。
 * 以 settings 的 family + selectedKey 为唯一选择来源，再通过执行入口注入的鉴权来源
 * 解析动态凭据。
 * Team key 继续复用 Account Request Auth 的 org/project resolver，失败时绝不回退个人 key。
 */
export async function resolveOffPeakCredentials(
  deps: OffPeakCredentialResolverDeps,
): Promise<OffPeakCredentialSnapshot> {
  // settings 可能在账号 Provider 解析期间切换。前后指纹不一致时重读一次，禁止拼接两代凭证。
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const registryRevision = deps.getRegistryRevision();
    const provider = await deps.resolveAccountProvider();
    const selection = resolveSelectedOffPeakCodingPlan(provider);
    // 登录渠道不等于套餐家族；关联材料必须由主会话 owner 一次性提供。
    const account = await deps.loadOAuthAccountMaterial(selection.providerFamily);
    if (!account) throw new OffPeakCodingPlanUnavailableError("connection_unavailable");
    const jwt = account.zcodeJwtToken?.trim();
    if (!jwt || !account.accessToken.trim()) {
      throw new OffPeakCredentialsUnavailableError("jwt");
    }

    if (
      !provider ||
      provider.access.family !== selection.providerFamily ||
      (selection.kind.endsWith("-team")
        ? provider.access.planKind !== "team-coding-plan"
        : provider.access.planKind !== "individual-coding-plan")
    ) {
      throw new OffPeakCodingPlanUnavailableError("connection_unavailable");
    }
    let codingPlanApiKey = "";
    let accountScope: string | undefined;
    try {
      const auth = await deps.accountRequestAuthService.resolveCurrent({
        providerId: selection.providerId,
        modelId: resolveOffPeakProviderId(selection.providerFamily),
        accountAccess: provider.access,
        reason: "off-peak",
      });
      codingPlanApiKey = auth.apiKey?.trim() ?? "";
      accountScope = auth.accountScope;
    } catch (error) {
      if (error instanceof AccountRequestCredentialUnavailableError) {
        throw new OffPeakCredentialsUnavailableError("codingPlanApiKey");
      }
      throw error;
    }
    if (!codingPlanApiKey) {
      throw new OffPeakCredentialsUnavailableError("codingPlanApiKey");
    }
    const latestProvider = await deps.resolveAccountProvider();
    const latestAccount = await deps.loadOAuthAccountMaterial(selection.providerFamily);
    // PAT 签发与当前连接解析都是异步步骤；最后的同步版本检查防止等待期间切换 Registry。
    if (
      createOffPeakSelectionFingerprint(provider) !==
        createOffPeakSelectionFingerprint(latestProvider) ||
      !isSameOAuthAccountMaterial(account, latestAccount) ||
      deps.getRegistryRevision() !== registryRevision
    )
      continue;
    return {
      ...selection,
      jwt,
      codingPlanApiKey,
      codingPlanAuthorization: account.accessToken.trim(),
      zcodeUserId: account.zcodeUserId,
      ...(accountScope ? { accountScope } : {}),
      ...(provider.baseURL ? { providerBaseURL: provider.baseURL } : {}),
    };
  }

  throw new OffPeakCodingPlanUnavailableError("selection_changed");
}

/** renderer 可见的脱敏支持快照；凭证原文始终留在 host/service 内存。 */
export async function resolveOffPeakCodingPlanSupport(
  deps: OffPeakCredentialResolverDeps,
): Promise<OffPeakCodingPlanSupport> {
  try {
    const snapshot = await resolveOffPeakCredentials(deps);
    return {
      supported: true,
      kind: snapshot.kind,
      providerFamily: snapshot.providerFamily,
      providerId: snapshot.providerId,
    };
  } catch (error) {
    if (error instanceof OffPeakCodingPlanUnavailableError) {
      return { supported: false, reason: error.reason };
    }
    if (error instanceof OffPeakCredentialsUnavailableError) {
      return {
        supported: false,
        reason: error.missing === "jwt" ? "jwt_missing" : "connection_unavailable",
      };
    }
    throw error;
  }
}
