import { createModels, ModelsError } from "@earendil-works/pi-ai/models";
import type { AuthInteraction, OAuthAuth, AuthResult } from "@earendil-works/pi-ai";
import { anthropicProvider } from "@earendil-works/pi-ai/providers/anthropic";
import { openaiCodexProvider } from "@earendil-works/pi-ai/providers/openai-codex";
import { xaiProvider } from "@earendil-works/pi-ai/providers/xai";
import { ModelRuntime } from "@earendil-works/pi-coding-agent";
import { join } from "node:path";
import { withFileLock, withPiAuthFetch } from "@ling/shared/node";
import type { PiSubscriptionOptions } from "./contract.js";
import { guardLogin, migratedCredentialStore } from "./credential-store.js";
export type { PiSubscriptionOptions };
export { createPiLogin } from "./interaction.js";

async function resolveOAuth(
  force: boolean,
  resolve: (options?: { minOAuthValidityMs: number }) => Promise<AuthResult | undefined>,
) {
  if (force) {
    // Pi 1.9 在锁内续期并保存成功后还会检查最短有效期。强制续期时只放宽这次检查，
    // 换票失败带有 cause，必须继续抛出，不能退回到服务端刚拒绝的旧凭据。
    try {
      return await resolve({ minOAuthValidityMs: Number.MAX_SAFE_INTEGER });
    } catch (error) {
      if (!(error instanceof ModelsError) || error.code !== "oauth" || error.cause !== undefined)
        throw error;
    }
  }
  return resolve();
}

export async function openNativeAccount(
  dir: string,
  id: string,
  transport: typeof globalThis.fetch,
) {
  const modelsPath = join(dir, "models.json");
  const runtime = await ModelRuntime.create({
    modelsPath,
    authPath: join(dir, "auth.json"),
    allowModelNetwork: false,
  });
  const provider = runtime.getProvider(id);
  const oauth = provider?.auth.oauth;
  if (!provider || !oauth || runtime.getError()) throw new Error("Pi OAuth unavailable");
  const credential = async () => (await runtime.listCredentials()).find((c) => c.providerId === id);
  const signedIn = async () => (await credential())?.type === "oauth";
  return {
    signedIn,
    async login(interaction: AuthInteraction) {
      if (await credential()) throw new Error("Pi credential already configured");
      const signal = interaction.signal ?? AbortSignal.timeout(600000);
      signal.throwIfAborted();
      const result = await withPiAuthFetch(transport, () =>
        oauth.login({ ...interaction, signal }),
      );
      // Pi.login 默认覆盖凭据。浏览器等待期间别的窗口可能保存了 Key，故只在提交时与配置编辑共用短锁。
      await withFileLock(modelsPath, async () => {
        signal.throwIfAborted();
        if (await credential()) throw new Error("Pi credential changed during sign-in");
        // 仅本次登录的私有实例复用已完成的授权，写入与刷新仍由 Pi.login 负责。
        runtime.registerNativeProvider({
          ...provider,
          auth: { ...provider.auth, oauth: { ...oauth, login: async () => result } },
        });
        await runtime.login(id, "oauth", { ...interaction, signal });
      });
    },
    async logout() {
      await withFileLock(modelsPath, async () => {
        if (await signedIn()) await runtime.logout(id);
      });
    },
    async authorize(force = false) {
      if (!(await signedIn())) return;
      const result = await withPiAuthFetch(transport, () =>
        resolveOAuth(force, (options) => runtime.getAuth(id, options)),
      );
      return result?.source === "OAuth" ? result : undefined;
    },
  };
}

// 已有订阅继续使用加密存储和独立账号 ID，登录、续期和请求鉴权都委托给 Pi。
export function createPiSubscription(options: PiSubscriptionOptions) {
  const { vendor } = options;
  const base = {
    anthropic: anthropicProvider,
    "openai-chatgpt": openaiCodexProvider,
    xai: xaiProvider,
  }[vendor]();
  const original = base.auth.oauth!;
  const id = "desktop-" + options.providerId,
    credentials = migratedCredentialStore(id, options);
  const oauth: OAuthAuth = {
    ...original,
    login: (interaction, ctx) =>
      guardLogin(options, interaction.signal, () =>
        withPiAuthFetch(options.fetch, () => original.login(interaction, ctx)),
      ),
    refresh: (cred, signal) => withPiAuthFetch(options.fetch, () => original.refresh(cred, signal)),
  };
  const models = createModels({ credentials });
  models.setProvider({ ...base, id, auth: { oauth }, getModels: () => [] });
  const authorize = (force = false) =>
    resolveOAuth(force, (options) => models.getAuth(id, options));
  const login = (interaction: AuthInteraction) => models.login(id, "oauth", interaction);
  const signedIn = async () => Boolean(await credentials.read(id));
  const logout = () => models.logout(id);
  function assertEndpoint(baseUrl: string) {
    const allowed = {
      anthropic: ["https://api.anthropic.com/v1", "https://api.anthropic.com"],
      "openai-chatgpt": [
        "https://chatgpt.com/backend-api/codex",
        "https://chatgpt.com/backend-api",
      ],
      xai: ["https://api.x.ai/v1"],
    };
    if (!allowed[vendor].includes(new URL(baseUrl).href.replace(/\/+$/, "")))
      throw new Error("Unexpected subscription endpoint");
  }
  return {
    id,
    sourceId: base.id,
    credentials,
    models,
    oauth,
    authorize,
    assertEndpoint,
    login,
    signedIn,
    logout,
  };
}

// 删除个人供应商后已无法查询 vendor，仍须使其他窗口尚未完成的登录失效。
export async function clearPiSubscription(
  options: Pick<PiSubscriptionOptions, "providerId" | "storage" | "lockDirectory">,
) {
  const id = "desktop-" + options.providerId;
  await migratedCredentialStore(id, options).delete(id);
}
