import type { CredentialStore, OAuthCredential } from "@earendil-works/pi-ai";
import { withFileLock } from "@ling/shared/node";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { z } from "zod";
import type { PiSubscriptionOptions } from "./contract.js";

const SUBSCRIPTION_OAUTH_REFRESH_SKEW_MS = 5 * 60_000;
type StoredSubscriptionToken = z.infer<typeof stored>;
const stored = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  expiresAt: z.number(),
  accountId: z.string().optional(),
});

// 旧格式已经提前五分钟过期。Pi 自己判断提前量，双向迁移只在格式边界折算一次。
function toPiCredential(token: StoredSubscriptionToken): OAuthCredential {
  return {
    type: "oauth",
    access: token.accessToken,
    refresh: token.refreshToken,
    expires: token.expiresAt + SUBSCRIPTION_OAUTH_REFRESH_SKEW_MS,
    ...(token.accountId ? { accountId: token.accountId } : {}),
  };
}

function decode(raw: string | null) {
  if (!raw) return;
  try {
    return toPiCredential(stored.parse(JSON.parse(raw)));
  } catch {
    return undefined;
  }
}

const loginKey = (providerId: string) => "subscription-login:" + providerId;

// 仅用令牌旧值做条件写入无法识别“未登录 → 退出 → 迟到回调”，跨窗口必须校验本次登录。
export async function guardLogin(
  { storage, providerId }: PiSubscriptionOptions,
  signal: AbortSignal,
  run: () => Promise<OAuthCredential>,
) {
  const key = loginKey(providerId);
  const loginId = randomUUID();
  await storage.updateMany(
    { [key]: loginId },
    { expected: {}, assertCurrent: () => signal.throwIfAborted() },
  );
  try {
    signal.throwIfAborted();
    const result = await run();
    signal.throwIfAborted();
    return { ...result, loginId };
  } catch (error) {
    await storage.updateMany({ [key]: null }, { expected: { [key]: loginId } });
    throw error;
  }
}

export function migratedCredentialStore(
  id: string,
  {
    storage,
    providerId,
    lockDirectory,
  }: Pick<PiSubscriptionOptions, "providerId" | "storage" | "lockDirectory">,
): CredentialStore {
  const key = "subscription-oauth:" + providerId;
  const lock = join(
    lockDirectory,
    `subscription-oauth-${providerId.replace(/[^a-zA-Z0-9._-]/g, "_")}.lock`,
  );
  const read = async () => decode(await storage.load(key));
  return {
    async read(requested, options) {
      options?.signal?.throwIfAborted();
      return requested === id ? read() : undefined;
    },
    async list() {
      return (await read()) ? [{ providerId: id, type: "oauth" }] : [];
    },
    async modify(requested, fn, options) {
      if (requested !== id) throw new Error("Unexpected Pi credential owner");
      return withFileLock(
        lock,
        async () => {
          options?.signal?.throwIfAborted();
          const raw = await storage.load(key);
          const current = decode(raw);
          const next = await fn(current);
          if (!next) return current;
          if (next.type !== "oauth") throw new Error("Expected subscription credentials");
          const value = stored.parse({
            accessToken: next.access,
            refreshToken: next.refresh,
            expiresAt: next.expires - SUBSCRIPTION_OAUTH_REFRESH_SKEW_MS,
            accountId: next.accountId,
          });
          const login = typeof next.loginId === "string" ? next.loginId : undefined;
          const pending = loginKey(providerId);
          const ok = await storage.updateMany(
            { [key]: JSON.stringify(value), ...(login ? { [pending]: null } : {}) },
            {
              expected: { [key]: raw, ...(login ? { [pending]: login } : {}) },
              assertCurrent: () => options?.signal?.throwIfAborted(),
            },
          );
          if (!ok) throw new Error("Subscription changed during authorization");
          return next;
        },
        { lockMaxWaitMs: 30000 },
      );
    },
    async delete(requested, options) {
      if (requested !== id) throw new Error("Unexpected Pi credential owner");
      await withFileLock(
        lock,
        async () => {
          options?.signal?.throwIfAborted();
          const raw = await storage.load(key);
          if (
            !(await storage.updateMany(
              { [key]: null, [loginKey(providerId)]: null },
              { expected: { [key]: raw } },
            ))
          )
            throw new Error("Subscription changed during logout");
        },
        { lockMaxWaitMs: 30000 },
      );
    },
  };
}
