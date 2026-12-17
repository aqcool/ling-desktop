import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ModelRuntime } from "@earendil-works/pi-coding-agent";
import { ModelSelectionFacade, ProviderSettingsFacade } from "@ling/provider";
import { NodeProviderConfigRuntime, NodeProviderRegistryRuntime } from "@ling/provider-node";
import { expect, it } from "vitest";

async function fixture() {
  const agentDir = await mkdtemp(join(tmpdir(), "pi-models-"));
  const personalFilePath = join(agentDir, "provider_config.json");
  const modelsPath = join(agentDir, "models.json");
  const authPath = join(agentDir, "auth.json");
  const open = () =>
    new NodeProviderConfigRuntime({ agentDir, personalFilePath, personalPollingIntervalMs: false });
  const legacy = JSON.stringify({
    schemaVersion: 1,
    config: {
      providerConfigRules: {
        providerRules: [
          {
            providerId: "fixture",
            providerName: "Fixture",
            config: {
              group: "standard-personal",
              access: { type: "api-key", apiKey: "legacy-only" },
              api: { type: "openai-chat-completions", baseUrl: "https://example.invalid/v1" },
              personalModelIds: ["local"],
            },
          },
        ],
      },
      modelConfigRules: { providerModelRules: [], manualProviderModelRules: [] },
    },
  });
  await writeFile(personalFilePath, legacy);
  return {
    agentDir,
    open,
    legacy,
    personalFilePath,
    modelsPath,
    authPath,
    clean: () => rm(agentDir, { recursive: true, force: true }),
  };
}

it("旧模型只导入一次，Pi 能独立读配置，保留原文件，删除后不会复活", async () => {
  const f = await fixture();
  try {
    for (let i = 0; i < 2; i++) {
      const r = f.open();
      try {
        await r.start();
        const snapshot = await r.personalRepository.read();
        expect(snapshot.providers.has("fixture")).toBe(true);
        expect(snapshot.providers.get("fixture")?.access?.toJSON()).toMatchObject({
          type: "api-key",
          piManaged: true,
        });
        expect(JSON.stringify(snapshot.providers.toJSON())).not.toContain("legacy-only");
        const pi = await ModelRuntime.create({
          modelsPath: f.modelsPath,
          authPath: f.authPath,
          allowModelNetwork: false,
        });
        expect(pi.getModel("fixture", "local")?.api).toBe("openai-completions");
        expect((await pi.getAuth("fixture"))?.auth?.apiKey).toBe("legacy-only");
        expect(
          JSON.parse(await readFile(f.modelsPath, "utf8")).providers.fixture.models,
        ).toHaveLength(1);
        if (i === 1)
          await r.personalRepository.update((s) => ({
            ...s,
            providers: s.providers.delete("fixture"),
          }));
      } finally {
        r.dispose();
      }
    }
    const r = f.open();
    try {
      await r.start();
      expect((await r.personalRepository.read()).providers.has("fixture")).toBe(false);
    } finally {
      r.dispose();
    }
    expect(await readFile(f.personalFilePath, "utf8")).toBe(f.legacy);
  } finally {
    await f.clean();
  }
});

it("选择菜单与设置使用 Pi 的模型名称，保留请求 ID", async () => {
  const f = await fixture();
  const r = new NodeProviderRegistryRuntime({
    agentDir: f.agentDir,
    personalFilePath: f.personalFilePath,
    personalPollingIntervalMs: false,
  });
  try {
    const model = { id: "local", name: "Custom Model V2" };
    const fixture = {
      api: "openai-completions",
      baseUrl: "https://example.invalid",
      models: [model],
    };
    await writeFile(f.modelsPath, JSON.stringify({ providers: { fixture } }));
    await writeFile(f.authPath, JSON.stringify({ fixture: { type: "api_key", key: "test" } }));
    await r.start();
    const selection = new ModelSelectionFacade(r.registryService).getView();
    const settings = new ProviderSettingsFacade(r.registryService).getView();
    expect(selection.providers[0]?.models[0]).toMatchObject({
      modelId: model.id,
      config: { displayName: model.name },
    });
    expect(settings.providers[0]?.models[0]).toMatchObject({
      modelId: model.id,
      effectiveConfig: { displayName: model.name },
    });
  } finally {
    r.dispose();
    await f.clean();
  }
});

it("原生配置和凭据优先，设置不泄露凭据，保留未知配置", async () => {
  const f = await fixture();
  const r = f.open();
  try {
    const native = {
      providers: {
        fixture: {
          api: "openai-completions",
          baseUrl: "https://native.invalid",
          models: [{ id: "native", contextWindow: 32100 }],
          headers: { "X-Secret": "private-header" },
        },
      },
    };
    await writeFile(f.modelsPath, JSON.stringify(native));
    const auth = JSON.stringify({ fixture: { type: "api_key", key: "native-secret" } });
    await writeFile(f.authPath, auth);
    await r.start();
    const data = (await r.personalRepository.read()).providers.toJSON();
    expect(JSON.stringify(data)).toContain("https://native.invalid");
    expect(JSON.stringify(data)).not.toMatch(/native-secret|private-header/);
    await r.personalRepository.update((s) => ({ ...s, providerOrder: ["fixture"] }));
    expect(JSON.parse(await readFile(f.modelsPath, "utf8"))).toMatchObject(native);
    expect(await readFile(f.authPath, "utf8")).toBe(auth);
  } finally {
    r.dispose();
    await f.clean();
  }
});
it("损坏的 Pi 配置不被迁移或设置覆盖", async () => {
  const f = await fixture();
  const r = f.open();
  try {
    await writeFile(f.modelsPath, "{");
    await r.start();
    await expect(r.personalRepository.update((s) => s)).rejects.toThrow();
    expect(await readFile(f.modelsPath, "utf8")).toBe("{");
  } finally {
    r.dispose();
    await f.clean();
  }
});

it("旧服务选择不同于 Pi 内置的协议时按原协议执行，未改协议的服务跟随 Pi", async () => {
  const f = await fixture();
  const r = f.open();
  try {
    const data = JSON.parse(f.legacy);
    const [provider] = data.config.providerConfigRules.providerRules;
    provider.providerId = "deepseek";
    provider.templateId = "deepseek";
    provider.config.api.type = "anthropic-messages";
    provider.config.modelOrder = ["deepseek-flash"];
    provider.config.personalModelIds = [];
    await writeFile(f.personalFilePath, JSON.stringify(data));
    await r.start();
    const pi = await ModelRuntime.create({ modelsPath: f.modelsPath, authPath: f.authPath });
    expect(pi.getModel("deepseek", "deepseek-flash")?.api).toBe("anthropic-messages");
    expect(pi.getModel("deepseek", "deepseek-flash")?.baseUrl).toBe("https://example.invalid/v1");
  } finally {
    r.dispose();
    await f.clean();
  }
});

it("自定义供应商只填地址也能继续编辑，保存模型后原生修改立即可见", async () => {
  const f = await fixture();
  const r = f.open();
  try {
    const data = JSON.parse(f.legacy);
    data.config.providerConfigRules.providerRules[0].config.personalModelIds = [];
    await writeFile(f.personalFilePath, JSON.stringify(data));
    await r.start();
    const saved = (await r.personalRepository.read()).providers.get("fixture");
    expect(saved?.api?.baseUrl).toBe("https://example.invalid/v1");
    const native = JSON.parse(await readFile(f.modelsPath, "utf8"));
    native.providers.fixture.models = [{ id: "from-pi", contextWindow: 54321 }];
    await writeFile(f.modelsPath, JSON.stringify(native));
    const updated = await r.configService.read();
    expect(updated.personalProviders.get("fixture")?.personalModelIds).toEqual(["from-pi"]);
    expect(
      updated.lingBuiltinModelRules.resolve({
        providerId: "fixture",
        templateId: "fixture",
        modelId: "from-pi",
      }).properties?.contextWindow,
    ).toBe(54321);
  } finally {
    r.dispose();
    await f.clean();
  }
});

it("Pi 已有 OAuth 凭据时不替换账号和服务地址", async () => {
  const f = await fixture();
  const r = f.open();
  try {
    const auth = JSON.stringify({
      "openai-codex": {
        type: "oauth",
        access: "isolated-fixture",
        refresh: "isolated-refresh",
        expires: Date.now() + 3600000,
      },
    });
    await writeFile(f.authPath, auth);
    await writeFile(
      f.personalFilePath,
      f.legacy.replace('"providerId":"fixture"', '"providerId":"openai-codex"'),
    );
    await r.start();
    const config = (await r.personalRepository.read()).providers.get("openai-codex");
    expect(config?.api?.baseUrl).not.toContain("example.invalid");
    expect(config?.access?.toJSON()).toMatchObject({ piManaged: true });
    expect(await readFile(f.authPath, "utf8")).toBe(auth);
  } finally {
    r.dispose();
    await f.clean();
  }
});

it("旧模型限制迁入 Pi 后只使用 Pi 的值和推理档位", async () => {
  const f = await fixture();
  const r = f.open();
  try {
    const data = JSON.parse(f.legacy);
    data.config.modelConfigRules.providerModelRules = [
      {
        providerId: "fixture",
        modelId: "local",
        config: {
          enabled: true,
          properties: { contextWindow: 12345 },
          optionSpecs: {
            maxOutputTokens: { max: 2345 },
            reasoningLevel: { values: ["legacy-only"], map: "{}" },
          },
        },
      },
    ];
    await writeFile(f.personalFilePath, JSON.stringify(data));
    await r.start();
    const native = JSON.parse(await readFile(f.modelsPath, "utf8"));
    expect(native.providers.fixture.models[0]).toMatchObject({
      contextWindow: 12345,
      maxTokens: 2345,
    });
    const prefs = await readFile(f.personalFilePath + ".ui.json", "utf8");
    expect(prefs).not.toContain("legacy-only");
    expect(prefs).not.toContain("12345");
    native.providers.fixture.models[0].contextWindow = 88888;
    await writeFile(f.modelsPath, JSON.stringify(native));
    const updated = await r.configService.read();
    const model = updated.lingBuiltinModelRules.resolve({
      providerId: "fixture",
      templateId: "fixture",
      modelId: "local",
    });
    expect(model.properties?.contextWindow).toEqual(88888);
    expect(model.optionSpecs?.reasoningLevel?.values).not.toContain("legacy-only");
  } finally {
    r.dispose();
    await f.clean();
  }
});

it("保存前 Pi 文件被外部修改，不覆盖新配置", async () => {
  const f = await fixture();
  const r = f.open();
  try {
    await r.start();
    const external = JSON.stringify({
      providers: {
        fixture: {
          api: "openai-completions",
          baseUrl: "https://updated.invalid",
          models: [{ id: "different" }],
        },
      },
    });
    const { NodePersonalProviderConfigRepository } = await import("@ling/provider-node");

    const repository = new NodePersonalProviderConfigRepository({
      filePath: f.personalFilePath,
      agentDir: join(f.modelsPath, ".."),
      pollingIntervalMs: false,
      commitGuard: async (write) => {
        await writeFile(f.modelsPath, external);
        await write();
      },
    });
    try {
      await expect(
        repository.update((s) => ({ ...s, providerOrder: ["fixture"] })),
      ).rejects.toThrow(/配置已更新/);
      expect(await readFile(f.modelsPath, "utf8")).toBe(external);
    } finally {
      repository.dispose();
    }
  } finally {
    r.dispose();
    await f.clean();
  }
});
