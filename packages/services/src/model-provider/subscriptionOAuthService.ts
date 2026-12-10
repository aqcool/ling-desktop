import { reportedReasoningEffortSchema } from "@zcode/shared/model-config";
import { clearPiSubscription, createPiSubscription } from "@zcode/provider-node/pi-auth";
import {
  describeSubscriptionTransportError,
  GROK_BUILD_SUBSCRIPTION,
  parseSubscriptionAuthorizationInput,
  SubscriptionOAuthExchangeError,
  type SubscriptionOAuthVendor,
} from "@zcode/provider";
import { z } from "zod";
import type { LocalCredentialService } from "#src/credential/credentialService.js";
import { createServiceLogger } from "#src/logger/serviceLogger.js";
import type {
  SubscriptionOAuthController,
  SubscriptionOAuthLoginStatus,
  SubscriptionRequestAuthDecision,
} from "./providerFacadeServices.js";

const log = createServiceLogger("subscription-oauth");
const LOGIN_TIMEOUT_MS = 5 * 60 * 1000;
const TOKEN_REQUEST_TIMEOUT_MS = 30_000;
const CHATGPT_ACCOUNT_HEADER = "ChatGPT-Account-ID";
const CHATGPT_USAGE_URL = "https://chatgpt.com/backend-api/wham/usage";
const CHATGPT_MODELS_URL = "https://chatgpt.com/backend-api/codex/models?client_version=0.169.0";
const GROK_SETTINGS_URL = `${GROK_BUILD_SUBSCRIPTION.baseUrl}/settings`;
const grokModelRouteSchema = z.object({
  model: z.string().nullish(),
  modelId: z.string().nullish(),
  hidden: z.boolean().nullish(),
});
const grokModelsSchema = z.object({
  data: z.array(
    grokModelRouteSchema.extend({
      id: z.string().nullish(),
      _meta: grokModelRouteSchema.nullish(),
    }),
  ),
});

const chatGptModelSchema = z.object({
  slug: z.string().min(1),
  supported_reasoning_levels: z.array(z.unknown()).nullish(),
  // 修复原因：Codex 后端可能对部分模型返回 null 而非省略字段，逐项容错避免单个字段异常拖垮整份目录。
  service_tiers: z.array(z.object({ id: z.string() })).nullish(),
  additional_speed_tiers: z.array(z.string()).nullish(),
});
const chatGptModelsSchema = z.object({
  models: z.array(z.unknown()),
});

const codexReasoningLevelSchema = z.object({ effort: reportedReasoningEffortSchema });

export interface SubscriptionModelCatalog {
  readonly fastModelIds: readonly string[];
  readonly reasoningLevels?: Readonly<Record<string, readonly string[]>>;
}

const emptyCatalog: SubscriptionModelCatalog = { fastModelIds: [] };

const chatGptUsageWindowSchema = z.object({
  used_percent: z.number().min(0),
  limit_window_seconds: z.number().int().positive(),
  reset_at: z.number().int().nonnegative(),
});
const chatGptUsageSchema = z.object({
  plan_type: z.string().min(1).nullish(),
  rate_limit: z
    .object({
      primary_window: chatGptUsageWindowSchema.nullish(),
      secondary_window: chatGptUsageWindowSchema.nullish(),
    })
    .nullish(),
  rate_limit_reset_credits: z.object({ available_count: z.number().int().nonnegative() }).nullish(),
});
const grokSettingsSchema = z.object({
  subscription_tier_display: z.string().trim().nullish(),
});

interface ActiveFlow {
  controller: AbortController;
  status?: SubscriptionOAuthLoginStatus;
  manual: PromiseWithResolvers<string>;
  done: PromiseWithResolvers<SubscriptionOAuthLoginStatus>;
}

export function createSubscriptionOAuthService(options: {
  readonly credentialService: Pick<LocalCredentialService, "load" | "updateMany">;
  readVendor(providerId: string): Promise<SubscriptionOAuthVendor | null>;
  /** 跨进程刷新锁目录：多窗口并发刷新一次性 refresh_token 时避免触发服务端重放吊销。 */
  readonly lockDirectory: string;
  /** Host 网络传输。裸 fetch 不走桌面代理，连接失败时界面只能看到 fetch failed。 */
  readonly fetch?: typeof globalThis.fetch;
  /** 凭据写入或删除之后通知模型目录。不传令牌。 */
  onAuthorizationChanged?(providerId: string, authorized: boolean): void;
}): SubscriptionOAuthController & {
  discoverModelCatalog(providerId: string): Promise<SubscriptionModelCatalog>;
  refreshRequestAuth(providerId: string): Promise<SubscriptionRequestAuthDecision>;
  waitForPendingRefreshes(timeoutMs?: number): Promise<void>;
} {
  const fetchImpl = options.fetch ?? globalThis.fetch;
  const flows = new Map<string, ActiveFlow>();
  const failures = new Map<string, string>();
  const permanentFailures = new Set<string>();
  const refreshes = new Set<Promise<SubscriptionRequestAuthDecision>>();

  function client(providerId: string, vendor: SubscriptionOAuthVendor) {
    return createPiSubscription({
      providerId: providerId.trim(),
      vendor,
      storage: options.credentialService,
      lockDirectory: options.lockDirectory,
      fetch: fetchImpl,
    });
  }

  async function statusOf(providerId: string): Promise<SubscriptionOAuthLoginStatus> {
    const flow = flows.get(providerId);
    if (flow?.status) return flow.status;
    const vendor = await options.readVendor(providerId);
    const pi = vendor && client(providerId, vendor);
    const message = failures.get(providerId);
    if (pi && (await pi.credentials.read(pi.id)) && !permanentFailures.has(providerId))
      return { status: "signed-in" };
    return message ? { status: "failed", message } : { status: "signed-out" };
  }

  function closeFlow(providerId: string) {
    const flow = flows.get(providerId);
    flows.delete(providerId);
    flow?.controller.abort();
  }

  async function request(url: string, init: RequestInit): Promise<Response> {
    try {
      return await fetchImpl(url, init);
    } catch (error) {
      throw new Error(describeSubscriptionTransportError(error, url));
    }
  }

  async function resolveVendorAuth(
    providerId: string,
    vendor: SubscriptionOAuthVendor,
    forceRefresh = false,
  ): Promise<SubscriptionRequestAuthDecision> {
    const pi = client(providerId, vendor);
    const pending = (async (): Promise<SubscriptionRequestAuthDecision> => {
      try {
        const result = await pi.authorize(forceRefresh);
        const apiKey = result?.auth.apiKey ?? result?.auth.headers?.["x-api-key"];
        if (!apiKey) return { kind: "signed-out" };
        failures.delete(providerId);
        permanentFailures.delete(providerId);
        const account = result?.auth.headers?.[CHATGPT_ACCOUNT_HEADER];
        return {
          kind: "ready",
          apiKey,
          ...(account ? { headers: { [CHATGPT_ACCOUNT_HEADER]: account } } : {}),
        };
      } catch (error) {
        let cause = error;
        while (cause instanceof Error && cause.cause) cause = cause.cause;
        const permanent = cause instanceof SubscriptionOAuthExchangeError && cause.permanent;
        if (permanent) {
          permanentFailures.add(providerId);
          failures.set(providerId, "Sign-in expired.");
        }
        log.warn(undefined, "订阅令牌刷新失败", { providerId, vendor, permanent });
        return { kind: "signed-out" };
      }
    })();
    refreshes.add(pending);
    try {
      return await pending;
    } finally {
      refreshes.delete(pending);
    }
  }

  return {
    getStatus: statusOf,

    async discoverModelCatalog(providerId) {
      const vendor = await options.readVendor(providerId);
      if (vendor !== "openai-chatgpt" && vendor !== "xai") return emptyCatalog;
      const auth = await resolveVendorAuth(providerId, vendor);
      if (auth.kind !== "ready") return emptyCatalog;
      const url =
        vendor === "xai" ? `${GROK_BUILD_SUBSCRIPTION.baseUrl}/models-v2` : CHATGPT_MODELS_URL;
      const response = await request(url, {
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${auth.apiKey}`,
          ...(vendor === "xai" ? GROK_BUILD_SUBSCRIPTION.headers : auth.headers),
        },
        redirect: "error",
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) {
        await response.body?.cancel();
        throw new Error(`Subscription model catalog request failed (${response.status}).`);
      }
      const body: unknown = await response.json();
      if (vendor === "xai") {
        const { data } = grokModelsSchema.parse(body);
        const supportsFast = data.some(
          ({ id, model, modelId, hidden, _meta }) =>
            !(hidden ?? _meta?.hidden) &&
            [id, model, modelId, _meta?.model, _meta?.modelId].includes(
              GROK_BUILD_SUBSCRIPTION.fastModelId,
            ),
        );
        return supportsFast ? { fastModelIds: [GROK_BUILD_SUBSCRIPTION.modelId] } : emptyCatalog;
      }
      const { models: rawModels } = chatGptModelsSchema.parse(body);
      const models = rawModels.flatMap((entry) => {
        const parsed = chatGptModelSchema.safeParse(entry);
        return parsed.success ? [parsed.data] : [];
      });
      const fastModelIds = models
        .filter(
          (model) =>
            model.service_tiers?.some(({ id }) => id === "priority") ||
            model.additional_speed_tiers?.includes("fast"),
        )
        .map((model) => model.slug)
        .sort();
      const reasoningLevels = Object.fromEntries(
        [...models]
          .sort((a, b) => a.slug.localeCompare(b.slug))
          .flatMap((model) => {
            const levels = new Set<string>();
            for (const value of model.supported_reasoning_levels ?? []) {
              const parsed = codexReasoningLevelSchema.safeParse(value);
              if (parsed.success) levels.add(parsed.data.effort);
            }
            return levels.size ? [[model.slug, [...levels]] as const] : [];
          }),
      );
      return { fastModelIds, reasoningLevels };
    },

    async getUsage(providerId) {
      const vendor = await options.readVendor(providerId);
      if (vendor !== "openai-chatgpt" && vendor !== "xai") return { windows: [] };
      const auth = await resolveVendorAuth(providerId, vendor);
      if (auth.kind !== "ready") throw new Error("Subscription usage requires sign-in.");
      const response = await request(vendor === "xai" ? GROK_SETTINGS_URL : CHATGPT_USAGE_URL, {
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${auth.apiKey}`,
          ...(vendor === "xai" ? { "x-xai-token-auth": "xai-grok-cli" } : auth.headers),
        },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(TOKEN_REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) {
        await response.body?.cancel();
        throw new Error(`Subscription usage request failed (${response.status}).`);
      }
      const body: unknown = await response.json();
      if (vendor === "xai") {
        const { subscription_tier_display: planType } = grokSettingsSchema.parse(body);
        return { windows: [], planType: planType || undefined };
      }
      const payload = chatGptUsageSchema.parse(body);
      const limit = payload.rate_limit;
      const windows = [limit?.primary_window, limit?.secondary_window].flatMap((window) =>
        window
          ? [
              {
                windowSeconds: window.limit_window_seconds,
                usedPercent: window.used_percent,
                resetsAt: window.reset_at * 1000,
              },
            ]
          : [],
      );
      return {
        windows,
        planType: payload.plan_type ?? undefined,
        availableResetCount: payload.rate_limit_reset_credits?.available_count,
      };
    },

    async start(providerId) {
      const vendor = await options.readVendor(providerId);
      if (!vendor) throw new Error("This provider does not use subscription sign-in.");
      closeFlow(providerId);
      failures.delete(providerId);
      const pi = client(providerId, vendor);
      const ready = Promise.withResolvers<SubscriptionOAuthLoginStatus>();
      const flow: ActiveFlow = {
        controller: new AbortController(),
        manual: Promise.withResolvers(),
        done: Promise.withResolvers(),
      };
      flows.set(providerId, flow);
      const signal = AbortSignal.any([
        flow.controller.signal,
        AbortSignal.timeout(LOGIN_TIMEOUT_MS),
      ]);
      async function login(): Promise<SubscriptionOAuthLoginStatus> {
        try {
          await pi.models.login(pi.id, "oauth", {
            signal,
            prompt: () => flow.manual.promise,
            notify(event) {
              if (flows.get(providerId) !== flow) return;
              if (event.type === "auth_url")
                flow.status = { status: "waiting", mode: "browser", verificationUrl: event.url };
              if (event.type === "device_code")
                flow.status = {
                  status: "waiting",
                  mode: "device",
                  verificationUrl: event.verificationUri,
                  userCode: event.userCode,
                };
              if (flow.status) ready.resolve(flow.status);
            },
          });
          if (flows.get(providerId) !== flow) return { status: "signed-out" };
          permanentFailures.delete(providerId);
          failures.delete(providerId);
          options.onAuthorizationChanged?.(providerId, true);
          return { status: "signed-in" };
        } catch (error) {
          if (flows.get(providerId) !== flow) return { status: "signed-out" };
          const message = signal.aborted
            ? "Sign-in timed out."
            : error instanceof Error
              ? error.message
              : "Sign-in failed.";
          failures.set(providerId, message);
          return { status: "failed", message };
        } finally {
          if (flows.get(providerId) === flow) flows.delete(providerId);
        }
      }
      void login().then((status) => {
        flow.done.resolve(status);
        ready.resolve(status);
      });
      return ready.promise;
    },

    async submitCode(providerId, code) {
      const flow = flows.get(providerId);
      if (flow?.status?.status !== "waiting" || flow.status.mode !== "browser")
        throw new Error("Sign-in is not waiting for a code.");
      const parsed = parseSubscriptionAuthorizationInput(code);
      if (!parsed.code) throw new Error("Paste the authorization code.");
      if (
        parsed.state &&
        parsed.state !== new URL(flow.status.verificationUrl ?? "").searchParams.get("state")
      )
        throw new Error("Invalid sign-in callback.");
      flow.manual.resolve(code);
      return flow.done.promise;
    },

    async cancel(providerId) {
      closeFlow(providerId);
      failures.delete(providerId);
      return statusOf(providerId);
    },

    async signOut(providerId) {
      closeFlow(providerId);
      failures.delete(providerId);
      permanentFailures.delete(providerId);
      const vendor = await options.readVendor(providerId);
      if (vendor) {
        const pi = client(providerId, vendor);
        await pi.models.logout(pi.id);
      } else
        await clearPiSubscription({
          providerId: providerId.trim(),
          storage: options.credentialService,
          lockDirectory: options.lockDirectory,
        });
      options.onAuthorizationChanged?.(providerId, false);
      return { status: "signed-out" };
    },

    async resolveRequestAuth(providerId) {
      const vendor = await options.readVendor(providerId);
      return vendor ? resolveVendorAuth(providerId, vendor, false) : { kind: "not-subscription" };
    },

    async refreshRequestAuth(providerId) {
      const vendor = await options.readVendor(providerId);
      return vendor ? resolveVendorAuth(providerId, vendor, true) : { kind: "not-subscription" };
    },

    async waitForPendingRefreshes(timeoutMs = 4_000) {
      const pending = [...refreshes.values()];
      if (pending.length === 0) return;
      await Promise.race([
        Promise.allSettled(pending),
        new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
      ]);
    },
  };
}
