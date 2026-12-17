import { it, expect } from "vitest";
import { mkdtemp, rm, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ModelRuntime } from "@earendil-works/pi-coding-agent";
import { NodeProviderConfigRuntime } from "@ling/provider-node";
import { createPiLogin, openNativeAccount } from "@ling/provider-node/pi-auth";

it("Pi 支持哪些登录方式，桌面就提供哪些，旧订阅不再重复发布", async () => {
  const agentDir = await mkdtemp(join(tmpdir(), "pi-signin-"));
  const runtime = new NodeProviderConfigRuntime({
    agentDir,
    personalFilePath: join(agentDir, "old.json"),
    personalPollingIntervalMs: false,
  });
  try {
    const pi = await ModelRuntime.create({
      modelsPath: null,
      authPath: join(agentDir, "auth.json"),
    });
    const snapshot = await runtime.configService.read();
    const templates = snapshot.lingBuiltinProviderTemplates!;
    for (const source of pi.getProviders()) {
      if (!source.auth.oauth && !source.auth.apiKey) continue;
      expect(templates.get(source.id)?.config.access?.toJSON()).toMatchObject({
        piAuth: {
          ...(source.auth.oauth
            ? { oauthLabel: source.auth.oauth.loginLabel ?? source.auth.oauth.name }
            : {}),
          configured: pi.getProviderAuthStatus(source.id).configured,
          apiKey: !!source.auth.apiKey?.login,
        },
      });
    }
    expect(templates.get("typesafe")?.config.builtinModelIds).toHaveLength(0);
    expect(templates.get("chatgpt-subscription")).toBeUndefined();
  } finally {
    runtime.dispose();
    await rm(agentDir, { recursive: true, force: true });
  }
});
it("登录提示按步骤回答，错误步骤被拒绝，取消能释放等待中的输入", async () => {
  const flow = createPiLogin();
  const second = Promise.withResolvers<void>();
  const started = flow.start(async ({ prompt, notify }) => {
    notify({ type: "info", message: "Hint" });
    await prompt({ type: "select", message: "Pick", options: [{ id: "a", label: "A" }] });
    const pending = prompt({ type: "secret", message: "Private" });
    second.resolve();
    await pending;
  });
  await started;
  const first = flow.status();
  if (first.status !== "waiting" || !first.prompt) throw new Error("Missing prompt");
  expect(() => flow.answer("bad", "a")).toThrow();
  expect(() => flow.answer(first.prompt!.id, "bad")).toThrow();
  flow.answer(first.prompt.id, "a");
  await second.promise;
  expect(flow.status()).toMatchObject({ prompt: { type: "secret" } });
  expect(() => flow.answer(first.prompt!.id, "a")).toThrow();
  flow.cancel();
  expect(await flow.done).toEqual({ status: "signed-out" });
});
it("原生 Pi OAuth 授权、重读、退出只操作指定目录，使用代理回调", async () => {
  const dir = await mkdtemp(join(tmpdir(), "pi-login-"));
  try {
    const fetch: typeof globalThis.fetch = async () =>
      Response.json({
        access_token: "fixture-access",
        refresh_token: "fixture-refresh",
        expires_in: 3600,
      });
    const open = () => openNativeAccount(dir, "anthropic", fetch);
    const account = await open();
    let state = "";
    await account.login({
      notify(event) {
        if (event.type === "auth_url") state = new URL(event.url).searchParams.get("state")!;
      },
      prompt: async (p) => (p.type === "select" ? p.options.at(-1)!.id : "fixture#" + state),
    });
    expect(await (await open()).signedIn()).toBe(true);
    expect(JSON.parse(await readFile(join(dir, "auth.json"), "utf8")).anthropic.type).toBe("oauth");
    await (await open()).logout();
    expect(await (await open()).signedIn()).toBe(false);
    await writeFile(
      join(dir, "auth.json"),
      JSON.stringify({ anthropic: { type: "api_key", key: "fixture-key" } }),
    );
    await expect((await open()).login({ notify() {}, prompt: async () => "" })).rejects.toThrow();
    expect(JSON.parse(await readFile(join(dir, "auth.json"), "utf8")).anthropic.key).toBe(
      "fixture-key",
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

it("浏览器返回前另一窗口已保存 Key，迟到的授权不能覆盖它", async () => {
  const dir = await mkdtemp(join(tmpdir(), "pi-race-"));
  try {
    const account = await openNativeAccount(dir, "anthropic", async () => {
      await writeFile(
        join(dir, "auth.json"),
        JSON.stringify({ anthropic: { type: "api_key", key: "other-window" } }),
      );
      return Response.json({ access_token: "ignored", refresh_token: "ignored", expires_in: 3600 });
    });
    let state = "";
    await expect(
      account.login({
        notify(event) {
          if (event.type === "auth_url") state = new URL(event.url).searchParams.get("state")!;
        },
        prompt: async (p) => (p.type === "select" ? "copy_code" : "fixture#" + state),
      }),
    ).rejects.toThrow();
    await account.logout();
    expect(JSON.parse(await readFile(join(dir, "auth.json"), "utf8")).anthropic).toEqual({
      type: "api_key",
      key: "other-window",
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

it("同时登录的两个环境各自使用自己的代理，普通请求不受影响", async () => {
  const { withPiAuthFetch } = await import("@ling/shared/node");
  const original = globalThis.fetch;
  const ready = Promise.withResolvers<void>();
  const read = async () => (await fetch("data:text/plain,ordinary")).text();
  const first = withPiAuthFetch(
    async () => new Response("a"),
    async () => {
      await ready.promise;
      return read();
    },
  );
  const second = withPiAuthFetch(
    async () => new Response("b"),
    async () => {
      await ready.promise;
      return read();
    },
  );
  const other = read();
  ready.resolve();
  expect(await Promise.all([first, second, other])).toEqual(["a", "b", "ordinary"]);
  expect(globalThis.fetch).toBe(original);
});

it("自动回调使手动码输入失效，失败信息不泄露换票内容", async () => {
  const flow = createPiLogin();
  const callback = new AbortController();
  await flow.start(async ({ prompt, notify }) => {
    notify({ type: "device_code", userCode: "1234", verificationUri: "javascript:invalid" });
    await prompt({ type: "manual_code", message: "code", signal: callback.signal }).catch(() => {});
    throw new Error("sensitive upstream body");
  });
  const current = flow.status();
  if (current.status !== "waiting" || !current.prompt) throw new Error("missing prompt");
  expect(current.verificationUrl).toBeUndefined();
  callback.abort();
  expect(await flow.done).toEqual({ status: "failed", message: "failed" });
  expect(() => flow.answer(current.prompt!.id, "late")).toThrow();
});

it("Pi 环境变量与文件里保存的 Key 分开投影，复制配置不含明文", async () => {
  const dir = await mkdtemp(join(tmpdir(), "pi-key-source-"));
  const before = process.env.ANTHROPIC_API_KEY;
  process.env.ANTHROPIC_API_KEY = "env-fixture";
  const runtime = new NodeProviderConfigRuntime({
    agentDir: dir,
    personalFilePath: join(dir, "legacy.json"),
    personalPollingIntervalMs: false,
  });
  try {
    const read = async () =>
      (await runtime.configService.read())
        .lingBuiltinProviderTemplates!.get("anthropic")!
        .config.access!.toJSON();
    expect(await read()).toMatchObject({ piAuth: { storedKey: false, usingOAuth: false } });
    await writeFile(
      join(dir, "auth.json"),
      JSON.stringify({ anthropic: { type: "api_key", key: "disk-fixture" } }),
    );
    const entry = await read();
    expect(entry).toMatchObject({ piAuth: { storedKey: true, usingOAuth: false } });
    expect(JSON.stringify(entry)).not.toContain("fixture");
  } finally {
    if (before === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = before;
    runtime.dispose();
    await rm(dir, { recursive: true, force: true });
  }
});
it("历史订阅保留独立账号和加密存储，不复制到 Pi 凭据", async () => {
  const dir = await mkdtemp(join(tmpdir(), "pi-legacy-"));
  const personalFilePath = join(dir, "legacy.json");
  const runtime = new NodeProviderConfigRuntime({
    agentDir: dir,
    personalFilePath,
    personalPollingIntervalMs: false,
  });
  try {
    await writeFile(
      personalFilePath,
      JSON.stringify({
        schemaVersion: 1,
        config: {
          providerConfigRules: {
            providerRules: [
              {
                providerId: "chatgpt-subscription-2",
                providerName: "Old",
                templateId: "chatgpt-subscription",
                config: {
                  group: "standard-personal",
                  access: { type: "subscription-oauth", vendor: "openai-chatgpt" },
                },
              },
            ],
          },
          modelConfigRules: { providerModelRules: [], manualProviderModelRules: [] },
        },
      }),
    );
    await runtime.start();
    const entries = (await runtime.personalRepository.read()).providers.toJSON();
    expect(entries).toContainEqual(
      expect.objectContaining({
        providerId: "chatgpt-subscription-2",
        templateId: "openai-codex",
        config: expect.objectContaining({
          access: { type: "subscription-oauth", vendor: "openai-chatgpt" },
        }),
      }),
    );
    expect(
      (
        await ModelRuntime.create({ modelsPath: null, authPath: join(dir, "auth.json") })
      ).isUsingOAuth("openai-codex"),
    ).toBe(false);
  } finally {
    runtime.dispose();
    await rm(dir, { recursive: true, force: true });
  }
});

it("设备码登录不展示内部代码，Pi 续期后使用新凭据", async () => {
  const dir = await mkdtemp(join(tmpdir(), "pi-device-"));
  try {
    let tokens = 0;
    const account = await openNativeAccount(dir, "xai", async (_, init) => {
      const grant = new URLSearchParams(String(init?.body)).get("grant_type");
      if (!grant)
        return Response.json({
          device_code: "internal",
          user_code: "display",
          verification_uri: "https://example.invalid/verify",
          interval: 1,
          expires_in: 120,
        });
      tokens++;
      return Response.json({
        access_token: "fixture-" + tokens,
        refresh_token: "rotation-" + tokens,
        expires_in: 3600,
      });
    });
    const flow = createPiLogin();
    const first = await flow.start(account.login);
    expect(first).toMatchObject({
      mode: "device",
      userCode: "display",
      verificationUrl: "https://example.invalid/verify",
    });
    expect(JSON.stringify(first)).not.toContain("internal");
    expect(await flow.done).toEqual({ status: "signed-in" });
    expect((await account.authorize())?.auth.apiKey).toBe("fixture-1");
    expect((await account.authorize(true))?.auth.apiKey).toBe("fixture-2");
    expect((await account.authorize())?.auth.apiKey).toBe("fixture-2");
    expect(tokens).toBe(2);
    const unavailable = await openNativeAccount(dir, "xai", async () =>
      Response.json({ error: "rejected" }, { status: 400 }),
    );
    await expect(unavailable.authorize(true)).rejects.toThrow();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
