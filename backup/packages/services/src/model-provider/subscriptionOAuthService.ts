import {
  clearPiSubscription,
  createPiSubscription,
  createPiLogin,
  openNativeAccount,
} from "@ling/provider-node/pi-auth";
import type { SubscriptionOAuthVendor } from "@ling/provider";
import { readChatGptAccountId } from "./chatGptAccount.js";
import { z } from "zod";
import type { LocalCredentialService } from "#src/credential/credentialService.js";
import { createServiceLogger } from "#src/logger/serviceLogger.js";
import type {
  SubscriptionOAuthController,
  SubscriptionOAuthLoginStatus,
  SubscriptionRequestAuthDecision,
} from "./providerFacadeServices.js";

const log = createServiceLogger("subscription-oauth");
type Vendor = SubscriptionOAuthVendor | "pi";
const TOKEN_REQUEST_TIMEOUT_MS = 30_000;
const CHATGPT_ACCOUNT_HEADER = "ChatGPT-Account-ID";
const CHATGPT_USAGE_URL = "https://chatgpt.com/backend-api/wham/usage";
const chatGptUsageWindowSchema = z.object({
  used_percent: z.number().min(0),
  limit_window_seconds: z.number().int().positive(),
  reset_at: z.number().int().nonnegative(),
});
const chatGptUsageSchema = z.object({
  rate_limit: z
    .object({
      primary_window: chatGptUsageWindowSchema.nullish(),
      secondary_window: chatGptUsageWindowSchema.nullish(),
    })
    .nullish(),
});

export function createSubscriptionOAuthService(options: {
  readonly credentialService: Pick<LocalCredentialService, "load" | "updateMany">;
  readonly agentDir: string;
  readVendor(providerId: string): Promise<Vendor | null>;
  /** 跨进程刷新锁目录：多窗口并发刷新一次性 refresh_token 时避免触发服务端重放吊销。 */
  readonly lockDirectory: string;
  /** Host 网络传输。裸 fetch 不走桌面代理，连接失败时界面只能看到 fetch failed。 */
  readonly fetch?: typeof globalThis.fetch;
  /** 凭据写入或删除之后通知模型目录。不传令牌。 */
  onAuthorizationChanged?(providerId: string, authorized: boolean, legacy: boolean): void;
}): SubscriptionOAuthController & {
  resolveImageAuth(providerId: string, force?: boolean): Promise<SubscriptionRequestAuthDecision>;
  waitForPendingRefreshes(timeoutMs?: number): Promise<void>;
} {
  const fetchImpl = options.fetch ?? globalThis.fetch;
  const flows = new Map<string, ReturnType<typeof createPiLogin>>();
  const failures = new Map<string, "timeout" | "failed">();

  const refreshes = new Set<Promise<SubscriptionRequestAuthDecision>>();

  async function client(providerId: string, vendor: Vendor) {
    if (vendor === "pi") return openNativeAccount(options.agentDir, providerId, fetchImpl);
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

    if (flow) return flow.status();
    const vendor = await options.readVendor(providerId);
    if (vendor && (await (await client(providerId, vendor)).signedIn()))
      return { status: "signed-in" };
    const message = failures.get(providerId);
    return message ? { status: "failed", message } : { status: "signed-out" };
  }
  async function closeFlow(providerId: string) {
    const flow = flows.get(providerId);
    if (flow) {
      flow.cancel();
      await flow.done;
    }
    failures.delete(providerId);
  }
  async function resolveVendorAuth(
    providerId: string,
    vendor: Vendor,
    forceRefresh = false,
  ): Promise<SubscriptionRequestAuthDecision> {
    const pending = (async (): Promise<SubscriptionRequestAuthDecision> => {
      try {
        const pi = await client(providerId, vendor);
        const result = await pi.authorize(forceRefresh);
        const apiKey = result?.auth.apiKey ?? result?.auth.headers?.["x-api-key"];
        if (!apiKey) return { kind: "signed-out" };
        const account =
          vendor === "openai-chatgpt" || providerId === "openai-codex"
            ? readChatGptAccountId(apiKey)
            : undefined;
        return {
          kind: "ready",
          apiKey,
          ...(account ? { headers: { [CHATGPT_ACCOUNT_HEADER]: account } } : {}),
        };
      } catch {
        log.warn(undefined, "Pi 无法取得订阅凭据", { providerId, vendor });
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

    async getUsage(providerId) {
      const vendor = await options.readVendor(providerId);
      if (vendor !== "openai-chatgpt" && !(vendor === "pi" && providerId === "openai-codex"))
        return { windows: [] };
      const auth = await resolveVendorAuth(providerId, vendor);
      if (auth.kind !== "ready") throw new Error("Subscription usage requires sign-in.");
      const response = await fetchImpl(CHATGPT_USAGE_URL, {
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${auth.apiKey}`,
          ...auth.headers,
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
      return { windows };
    },

    async start(providerId) {
      const previous = flows.get(providerId);
      previous?.cancel();
      const flow = createPiLogin();
      flows.set(providerId, flow);
      failures.delete(providerId);
      void flow.done.then((result) => {
        if (flows.get(providerId) !== flow) return;
        flows.delete(providerId);
        if (result.status === "failed") failures.set(providerId, result.message);
      });
      void flow.start(async (interaction) => {
        await previous?.done;
        const vendor = await options.readVendor(providerId);
        if (!vendor) throw new Error("OAuth unavailable");
        const pi = await client(providerId, vendor);
        interaction.signal?.throwIfAborted();
        await pi.login(interaction);
        options.onAuthorizationChanged?.(providerId, true, vendor !== "pi");
      });
      return flow.status();
    },
    async submitCode(providerId, code, promptId) {
      const flow = flows.get(providerId);
      if (!flow) return statusOf(providerId);
      return flow.answer(promptId, code);
    },
    async cancel(providerId) {
      await closeFlow(providerId);
      return statusOf(providerId);
    },
    async signOut(providerId) {
      await closeFlow(providerId);
      const vendor = await options.readVendor(providerId);
      if (vendor) await (await client(providerId, vendor)).logout();
      else
        await clearPiSubscription({
          providerId,
          storage: options.credentialService,
          lockDirectory: options.lockDirectory,
        });
      options.onAuthorizationChanged?.(providerId, false, vendor !== "pi");
      return { status: "signed-out" };
    },
    async resolveRequestAuth(providerId) {
      const vendor = await options.readVendor(providerId);
      return vendor && vendor !== "pi"
        ? resolveVendorAuth(providerId, vendor)
        : { kind: "not-subscription" };
    },
    async resolveImageAuth(providerId, force) {
      const vendor = await options.readVendor(providerId);
      return vendor === "openai-chatgpt" || (vendor === "pi" && providerId === "openai-codex")
        ? resolveVendorAuth(providerId, vendor, force)
        : { kind: "not-subscription" };
    },
    async waitForPendingRefreshes(timeoutMs = 4000) {
      const pending = [
        ...refreshes,
        ...Array.from(flows.values(), (flow) => {
          flow.cancel();
          return flow.done;
        }),
      ];
      if (pending.length === 0) return;
      await Promise.race([
        Promise.allSettled(pending),
        new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
      ]);
    },
  };
}
