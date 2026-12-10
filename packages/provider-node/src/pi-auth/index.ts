import { createModels } from "@earendil-works/pi-ai/models";
import type { ModelAuth, OAuthAuth, ProviderAuthInteraction } from "@earendil-works/pi-ai";
import { anthropicProvider } from "@earendil-works/pi-ai/providers/anthropic";
import { openaiCodexProvider } from "@earendil-works/pi-ai/providers/openai-codex";
import { xaiProvider } from "@earendil-works/pi-ai/providers/xai";
import {
  GROK_BUILD_SUBSCRIPTION,
  buildSubscriptionAuthorizeUrl,
  buildSubscriptionOAuthHeaders,
  describeSubscriptionTransportError,
  parseSubscriptionAuthorizationInput,
  PERMANENT_OAUTH_ERROR_CODES,
  readChatGptAccountId,
  readStoredSubscriptionToken,
  readSubscriptionOAuthError,
  readSubscriptionOAuthErrorCode,
  subscriptionOAuthProfile,
  SubscriptionOAuthExchangeError,
} from "@zcode/provider";
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
import type { PiSubscriptionOptions } from "./contract.js";
import { guardLogin, migratedCredentialStore, toPiCredential } from "./credential-store.js";

export type { PiSubscriptionOptions } from "./contract.js";
const providers = {
  anthropic: anthropicProvider,
  "openai-chatgpt": openaiCodexProvider,
  xai: xaiProvider,
};
const deviceGrant = z.object({
  device_code: z.string().min(1),
  user_code: z.string().min(1),
  verification_uri: z.url().optional(),
  verification_uri_complete: z.url().optional(),
  interval: z.number().positive().optional(),
});

// Pi 内置登录直接使用全局 fetch。桌面需要沿用代理、自定义 CA、回调地址及设备码协议。
export function createPiSubscription(options: PiSubscriptionOptions) {
  const { vendor, providerId } = options;
  const profile = subscriptionOAuthProfile(vendor);
  const id = "desktop-" + providerId;
  const credentials = migratedCredentialStore(id, options);
  const models = createModels({ credentials });
  const base = providers[vendor]();
  async function post(url: string, body: Record<string, string>, signal: AbortSignal) {
    const json = vendor === "anthropic";
    try {
      const response = await options.fetch(url, {
        method: "POST",
        headers: buildSubscriptionOAuthHeaders(vendor, json ? "json" : "form"),
        body: json ? JSON.stringify(body) : new URLSearchParams(body),
        redirect: "error",
        signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
      });
      return { ok: response.ok, status: response.status, text: await response.text() };
    } catch (error) {
      signal.throwIfAborted();
      throw new Error(describeSubscriptionTransportError(error, url));
    }
  }

  async function exchange(body: Record<string, string>, signal: AbortSignal) {
    const { ok, status, text } = await post(
      profile.tokenUrl,
      { client_id: profile.clientId, ...body },
      signal,
    );
    if (!ok)
      throw new SubscriptionOAuthExchangeError(
        readSubscriptionOAuthError(text, status),
        (status === 400 || status === 401) &&
          PERMANENT_OAUTH_ERROR_CODES.has(readSubscriptionOAuthErrorCode(text)),
      );
    return readStoredSubscriptionToken(vendor, text, body.grant_type === "refresh_token");
  }

  async function deviceLogin({ notify, signal }: ProviderAuthInteraction) {
    const result = await post(
      profile.deviceCodeUrl!,
      {
        client_id: profile.clientId,
        scope: profile.scope,
        ...(profile.deviceReferrer ? { referrer: profile.deviceReferrer } : {}),
      },
      signal,
    );
    if (!result.ok) throw new Error(readSubscriptionOAuthError(result.text, result.status));
    const device = deviceGrant.parse(JSON.parse(result.text));
    const verificationUri = device.verification_uri_complete ?? device.verification_uri;
    if (!verificationUri || new URL(verificationUri).protocol !== "https:")
      throw new Error("Invalid device verification URL");
    notify({ type: "device_code", verificationUri, userCode: device.user_code });
    let interval = Math.max(5, device.interval ?? 5);
    while (true) {
      await delay(interval * 1000, undefined, { signal });
      const { ok, status, text } = await post(
        profile.tokenUrl,
        {
          client_id: profile.clientId,
          device_code: device.device_code,
          grant_type: "urn:ietf:params:oauth:grant-type:device_code",
        },
        signal,
      );
      if (ok) return toPiCredential(readStoredSubscriptionToken(vendor, text));
      const error = readSubscriptionOAuthErrorCode(text);
      if (error === "slow_down") interval += 5;
      else if (error !== "authorization_pending")
        throw new Error(readSubscriptionOAuthError(text, status));
    }
  }

  async function login(interaction: ProviderAuthInteraction) {
    if (vendor === "xai") return deviceLogin(interaction);
    const { signal } = interaction;
    const verifier = randomBytes(32).toString("base64url");
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    const state = randomBytes(16).toString("base64url");
    const url = buildSubscriptionAuthorizeUrl({ vendor, challenge, state });
    const server = createServer();
    const callback = new Promise<string>((resolve, reject) => {
      const cancelled = () => reject(signal.reason);
      signal.addEventListener("abort", cancelled, { once: true });
      server.once("close", () => signal.removeEventListener("abort", cancelled));
      server.on("request", (req, res) => {
        let redirect: URL;
        try {
          redirect = new URL(req.url ?? "", "http://localhost");
        } catch {
          res.writeHead(400).end();
          return;
        }
        if (
          redirect.pathname !== profile.callbackPath ||
          redirect.searchParams.get("state") !== state
        ) {
          res.writeHead(400).end("Invalid callback");
          return;
        }
        const code = redirect.searchParams.get("code");
        if (!code || redirect.searchParams.has("error")) {
          res.writeHead(400).end("Sign-in did not complete.");
          if (redirect.searchParams.has("error")) reject(new Error("Sign-in was declined."));
          return;
        }
        res.end("Authorization received. You can close this window.");
        resolve(code);
      });
    });
    // 端口被占用时仍允许从设置粘贴回调。两条路径只能兑换一次。
    server.on("error", () => {
      /* 手动粘贴仍可完成授权。 */
    });
    server.listen(profile.callbackPort, "127.0.0.1");
    try {
      interaction.notify({ type: "auth_url", url });
      const manual = interaction
        .prompt({ type: "manual_code", message: "Paste the authorization code.", signal })
        .then((raw) => {
          const parsed = parseSubscriptionAuthorizationInput(raw);
          if (!parsed.code || (parsed.state && parsed.state !== state))
            throw new Error("Invalid sign-in callback.");
          return parsed.code;
        });
      const code = await Promise.race([callback, manual]);
      return toPiCredential(
        await exchange(
          {
            grant_type: "authorization_code",
            code,
            code_verifier: verifier,
            redirect_uri: profile.redirectUri!,
            ...(vendor === "anthropic" ? { state } : {}),
          },
          signal,
        ),
      );
    } finally {
      server.close();
    }
  }
  const oauth: OAuthAuth = {
    ...base.auth.oauth!,
    login: (interaction) => guardLogin(options, interaction.signal, () => login(interaction)),
    async refresh(current, signal) {
      const next = await exchange(
        { grant_type: "refresh_token", refresh_token: current.refresh },
        signal,
      );
      return toPiCredential({
        ...next,
        refreshToken: next.refreshToken || current.refresh,
        accountId:
          next.accountId ?? (typeof current.accountId === "string" ? current.accountId : undefined),
      });
    },
    async toAuth(credential): Promise<ModelAuth> {
      const accountId =
        typeof credential.accountId === "string"
          ? credential.accountId
          : readChatGptAccountId(credential.access);
      if (vendor === "anthropic") return { headers: { "x-api-key": credential.access } };
      return {
        apiKey: credential.access,
        ...(vendor === "openai-chatgpt" && accountId
          ? { headers: { "ChatGPT-Account-ID": accountId } }
          : {}),
      };
    },
  };
  models.setProvider({ ...base, id, auth: { oauth }, getModels: () => [] });
  async function authorize(forceRefresh = false) {
    // 仅在服务端拒绝当前令牌时强制续期，锁内已换新的令牌不能再次兑换。
    if (forceRefresh) {
      const previous = await credentials.read(id);
      await credentials.modify(id, async (current) =>
        current?.type === "oauth" &&
        previous?.type === "oauth" &&
        current.refresh === previous.refresh &&
        current.access === previous.access
          ? oauth.refresh(current, AbortSignal.timeout(30000))
          : undefined,
      );
    }
    return models.getAuth(id);
  }
  function assertEndpoint(baseUrl: string) {
    const allowed = {
      anthropic: ["https://api.anthropic.com/v1", "https://api.anthropic.com"],
      "openai-chatgpt": ["https://chatgpt.com/backend-api/codex"],
      xai: ["https://api.x.ai/v1", GROK_BUILD_SUBSCRIPTION.baseUrl],
    };
    if (!allowed[vendor].includes(new URL(baseUrl).href.replace(/\/+$/, "")))
      throw new Error("Unexpected subscription endpoint");
  }
  return { id, credentials, models, oauth, authorize, assertEndpoint };
}

// 删除个人供应商后已无法查询 vendor，仍须使其他窗口尚未完成的登录失效。
export async function clearPiSubscription(
  options: Pick<PiSubscriptionOptions, "providerId" | "storage" | "lockDirectory">,
) {
  const id = "desktop-" + options.providerId;
  await migratedCredentialStore(id, options).delete(id);
}
