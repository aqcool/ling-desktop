import { createHash, randomUUID } from "node:crypto";
import { readFile, stat, unlink } from "node:fs/promises";
import { join } from "node:path";
import { ModelRuntime, SettingsManager } from "@earendil-works/pi-coding-agent";
import { getSupportedThinkingLevels } from "@earendil-works/pi-ai";
import {
  type ProviderConfigLayerSnapshot,
  type ProviderConfigLayerUpdate,
  ModelConfigRules,
  ProviderConfigMap,
} from "@ling/provider";
import { atomicWritePrivateTextFile, withFileLock } from "@ling/shared/node";
import { z } from "zod";
import { desktopEndpoint, projectPiCatalog, subscriptionSources } from "./pi-catalog.js";
import {
  decodeProviderConfigFile,
  encodeProviderConfigFile,
} from "./provider-config-file-codec.js";

const providerSchema = z.looseObject({
  api: z.string().optional(),
  baseUrl: z.string().optional(),
  apiKey: z.string().optional(),
  models: z.array(z.looseObject({ id: z.string() })).optional(),
  modelOverrides: z.record(z.string(), z.record(z.string(), z.unknown())).optional(),
});
const fileSchema = z.looseObject({ providers: z.record(z.string(), providerSchema) });
type Document = z.infer<typeof fileSchema>;
type Rule = ReturnType<
  typeof encodeProviderConfigFile
>["config"]["providerConfigRules"]["providerRules"][number];
const empty: ProviderConfigLayerUpdate = {
  providers: ProviderConfigMap.empty(),
  models: ModelConfigRules.empty(),
};
const hash = (data: unknown) => createHash("sha256").update(JSON.stringify(data)).digest("hex");
const apiNames = {
  "openai-chat-completions": "openai-completions",
  "openai-responses": "openai-responses",
  "anthropic-messages": "anthropic-messages",
} as const;
async function optional(path: string) {
  try {
    return await readFile(path, "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return;
    throw e;
  }
}
async function stamp(path: string) {
  const s = await stat(path, { bigint: true }).catch((e) => {
    if (e.code !== "ENOENT") throw e;
    return undefined;
  });
  return s && [s.ino, s.mtimeNs, s.size].join("/");
}
function decodeDesktopFile(raw: string) {
  try {
    return decodeProviderConfigFile(JSON.parse(raw));
  } catch {
    throw new Error("桌面模型配置无效，原文件已保留");
  }
}
function preferences(update: ProviderConfigLayerUpdate) {
  const data = encodeProviderConfigFile(update);
  const rules = data.config.providerConfigRules;
  rules.providerRules = rules.providerRules.map((rule) => {
    if (rule.config.access?.type === "subscription-oauth")
      return { ...rule, config: { ...rule.config, api: undefined } };
    const { api, access: _access, personalModelIds: _ids, ...ui } = rule.config;
    return {
      ...rule,
      config: { ...ui, ...(!api?.baseUrl && api ? { api: { type: api.type } } : {}) },
    };
  });
  // 历史手动模式冻结过一份模型能力。保留桌面展示偏好，不能再用它覆盖 Pi 配置。
  const { providerModelRules, manualProviderModelRules } = data.config.modelConfigRules;
  data.config.modelConfigRules = {
    providerModelRules: [...providerModelRules, ...manualProviderModelRules]
      .map(({ providerId, modelId, config }) => {
        const { contextWindow: _context, inputFormat, ...properties } = config.properties ?? {};
        const { supportsImage: _image, ...formats } = inputFormat ?? {};
        return {
          providerId,
          modelId,
          config: {
            enabled: config.enabled,
            ...(Object.keys(properties).length || Object.keys(formats).length
              ? {
                  properties: {
                    ...properties,
                    ...(Object.keys(formats).length ? { inputFormat: formats } : {}),
                  },
                }
              : {}),
          },
        };
      })
      .filter(({ config }) => config.enabled !== undefined || config.properties),
    manualProviderModelRules: [],
  };
  return data;
}
// 仅用于导入曾经以产品模板 ID 保存的配置。目录和能力始终从 Pi 查询。
const legacyIds = new Map([
  ["zai-standard-api", "zai"],
  ["moonshot-kimi", "moonshotai-cn"],
  ["xiaomi-mimo", "xiaomi"],
]);
function modelDefinition(pi: ModelRuntime, provider: string, id: string, api?: string) {
  const m = pi.getModel(provider, id);
  return m
    ? {
        id,
        name: m.name,
        api: api ?? m.api,
        contextWindow: m.contextWindow,
        maxTokens: m.maxTokens,
        reasoning: m.reasoning,
        input: [...m.input],
        thinkingLevelMap: m.thinkingLevelMap,
      }
    : { id, api };
}
function newProvider(rule: Rule, pi: ModelRuntime): Document["providers"][string] | undefined {
  const { api, personalModelIds, modelOrder } = rule.config;
  const template = rule.templateId ?? rule.providerId;
  const source = legacyIds.get(template) ?? template;
  const models = pi.getModels(source);
  const baseUrl = api?.baseUrl ?? models[0]?.baseUrl;
  if (!baseUrl) return;
  const ids = new Set([...(personalModelIds ?? []), ...(modelOrder ?? [])]);
  if (!pi.getProvider(rule.providerId)) for (const m of models) ids.add(m.id);
  const type = api?.type ? apiNames[api.type] : models[0]?.api;
  if (api?.headers && Object.values(api.headers).some((v) => v.trim().startsWith("!")))
    throw new Error("请检查旧服务的请求头");
  return {
    baseUrl,
    api: type,
    models: [...ids]
      .filter((id) => !pi.getModel(rule.providerId, id))
      .map((id) => modelDefinition(pi, source, id, type)),
    ...(api?.headers ? { headers: api.headers } : {}),
  };
}
function endpointWithoutModel(provider: z.infer<typeof providerSchema>) {
  const type = (Object.keys(apiNames) as (keyof typeof apiNames)[]).find(
    (k) => apiNames[k] === provider.api,
  );
  return { type, baseUrl: provider.baseUrl };
}
function projectPersonal(pi: ModelRuntime, document: Document, prefs: ProviderConfigLayerUpdate) {
  const data = encodeProviderConfigFile(prefs);
  const rules = new Map(
    data.config.providerConfigRules.providerRules.map((r) => [r.providerId, r]),
  );
  // 旧版授权入口曾用别名当模板。只在加载旧账号时还原身份，新目录只有 Pi 原生供应商。
  for (const rule of rules.values()) {
    const legacy = subscriptionSources.find(([id]) => id === rule.templateId);
    if (!legacy) continue;
    rule.templateId = legacy[1];
    rule.config.access = { type: "subscription-oauth", vendor: legacy[2] };
  }
  for (const provider of pi.getProviders()) {
    const id = provider.id;
    const model = pi.getModels(id)[0] ?? pi.getAllModels(id)[0];
    const providerConfig = document.providers[id];
    if (!providerConfig && (!model || (!pi.hasConfiguredAuth(id) && !rules.has(id)))) continue;
    const prev = rules.get(id);
    if (prev?.config.access?.type === "subscription-oauth") continue;
    const configured = pi.hasConfiguredAuth(id);
    rules.set(id, {
      ...prev,
      providerId: id,
      providerName: prev?.providerName ?? provider.name ?? id,
      templateId: model ? id : undefined,
      config: {
        ...prev?.config,
        group: "standard-personal",
        api: model ? desktopEndpoint(model) : endpointWithoutModel(providerConfig ?? {}),
        access: { type: "api-key", ...(configured ? { piManaged: true } : {}) },
        personalModelIds: providerConfig?.models?.map((m) => m.id) ?? [],
      },
    });
  }
  data.config.providerConfigRules.providerRules = [...rules.values()];
  return decodeProviderConfigFile(data);
}

interface State {
  signature: string;
  pi: ModelRuntime;
  document: Document;
  catalog: ProviderConfigLayerSnapshot;
  personal: ProviderConfigLayerSnapshot;
}
export class PiModelStore {
  readonly modelsPath: string;
  readonly authPath: string;
  readonly #prefs: string;
  readonly #legacy: string;
  readonly #dir: string;
  #cached?: State;
  #pending?: Promise<State>;
  constructor(dir: string, legacy: string) {
    this.#dir = dir;
    this.modelsPath = join(dir, "models.json");
    this.authPath = join(dir, "auth.json");
    this.#legacy = legacy;
    this.#prefs = legacy + ".ui.json";
  }
  async #signature() {
    return (
      await Promise.all(
        [
          this.modelsPath,
          this.authPath,
          this.#prefs,
          join(this.#dir, "models-store.json"),
          join(this.#dir, "settings.json"),
        ].map(stamp),
      )
    ).join("|");
  }
  async #runtime(modelsPath = this.modelsPath) {
    const pi = await ModelRuntime.create({
      modelsPath,
      authPath: this.authPath,
      allowModelNetwork: false,
    });
    if (pi.getError()) throw new Error("Pi 模型配置无效，请检查 models.json");
    return pi;
  }
  async #load(recheck = true): Promise<State> {
    const signature = await this.#signature();
    if (this.#cached?.signature === signature) return this.#cached;
    const raw = await optional(this.modelsPath);
    let document: Document;
    try {
      document = fileSchema.parse(raw === undefined ? { providers: {} } : JSON.parse(raw));
    } catch {
      throw new Error("Pi 模型配置无效，请检查 models.json");
    }
    const pi = await this.#runtime();
    const ui = await optional(this.#prefs);
    const prefs = ui === undefined ? empty : decodeDesktopFile(ui);
    const personal = projectPersonal(pi, document, prefs);
    const rawSettings = await optional(join(this.#dir, "settings.json"));
    const settings = SettingsManager.fromStorage(
      {
        withLock(scope, fn) {
          fn(scope === "global" ? rawSettings : undefined);
        },
      },
      { projectTrusted: false },
    );
    const providerId = settings.getDefaultProvider(),
      modelId = settings.getDefaultModel();
    const model = providerId && modelId ? pi.getModel(providerId, modelId) : undefined;
    const defaultModelSelection =
      personal.defaultModelSelection ??
      (model
        ? {
            providerId: model.provider,
            modelId: model.id,
            options: {
              reasoningLevel:
                settings.getDefaultThinkingLevel() ?? getSupportedThinkingLevels(model)[0],
            },
          }
        : undefined);
    const revision = hash([
      pi
        .getModels()
        .map((m) => [
          m.provider,
          m.id,
          m.name,
          m.api,
          m.baseUrl,
          m.contextWindow,
          m.maxTokens,
          m.input,
          m.reasoning,
          m.thinkingLevelMap,
          pi.isUsingOAuth(m.provider),
          pi.getProviderAuthStatus(m.provider).source,
        ]),
      raw,
    ]);
    // Pi 初次加载可能创建凭据文件。此时重新读一份稳定快照，不能把新文件的版本号标在旧数据上。
    if (signature !== (await this.#signature())) {
      if (recheck) return this.#load(false);
      throw new Error("Pi 配置已更新，请刷新后重试");
    }
    const catalog = projectPiCatalog(pi, revision, document.providers);
    return (this.#cached = {
      signature,
      pi,
      document,
      catalog,
      personal: {
        ...personal,
        defaultModelSelection,
        revision: hash([encodeProviderConfigFile(personal), defaultModelSelection, revision]),
      },
    });
  }
  async #initialize() {
    if (!this.#cached && (await optional(this.#prefs)) === undefined) {
      await withFileLock(this.modelsPath, async () => {
        if ((await optional(this.#prefs)) !== undefined) return;
        const old = await optional(this.#legacy);
        if (old === undefined) {
          await atomicWritePrivateTextFile(this.#prefs, JSON.stringify(preferences(empty)));
          return;
        }
        const update = decodeDesktopFile(old);
        const state = await this.#load();
        try {
          await this.#commit(state, update, true);
        } finally {
          this.#cached = undefined;
        }
      });
    }
    return this.#load();
  }
  read() {
    if (!this.#pending)
      this.#pending = this.#initialize().finally(() => {
        this.#pending = undefined;
      });
    return this.#pending;
  }
  async refresh() {
    const state = await this.read();
    await state.pi.refresh({ allowNetwork: process.env.PI_OFFLINE === undefined });
    this.#cached = undefined;
  }
  async update(
    transform: (s: ProviderConfigLayerSnapshot) => ProviderConfigLayerUpdate,
    guard?: (write: () => Promise<void>) => Promise<void>,
  ) {
    await this.read();
    return withFileLock(this.modelsPath, async () => {
      const state = await this.#load();
      const next = decodeProviderConfigFile(encodeProviderConfigFile(transform(state.personal)));
      const write = () => this.#commit(state, next, false);
      if (guard) await guard(write);
      else await write();
      return (await this.#load()).personal;
    });
  }
  async #commit(state: State, update: ProviderConfigLayerUpdate, migrate: boolean) {
    const doc = structuredClone(state.document);
    const { pi } = state;
    const keys = new Map<string, string | undefined>();
    const before = new Map(
      state.personal.providers.toJSON().map((rule) => [rule.providerId, rule]),
    );
    const next = update.providers.toJSON();
    if (!migrate)
      for (const [id, rule] of before) {
        if (
          next.some((r) => r.providerId === id) ||
          rule.config.access?.type === "subscription-oauth"
        )
          continue;
        delete doc.providers[id];
        keys.set(id, undefined);
      }
    for (const rule of next) {
      const id = rule.providerId;
      const prev = before.get(id);
      const { access, api, personalModelIds } = rule.config;
      if (
        access?.type === "subscription-oauth" ||
        subscriptionSources.some(([alias]) => alias === rule.templateId) ||
        id.startsWith("account:")
      )
        continue;
      if (["__proto__", "constructor", "prototype"].includes(id))
        throw new Error("无效的供应商 ID");
      if (migrate && (Object.hasOwn(doc.providers, id) || pi.hasConfiguredAuth(id))) continue;
      if (JSON.stringify(prev) === JSON.stringify(rule)) continue;
      const key = access?.apiKey?.trim();
      if (
        access?.apiKey != null &&
        (key ||
          (prev?.config.access?.type === "api-key" &&
            (prev.config.access.piManaged || pi.getProviderAuthStatus(id).source === "stored")))
      ) {
        if (key?.includes("•") || key?.startsWith("!"))
          throw new Error("请使用 API Key 或环境变量名");
        keys.set(id, key || undefined);
      }
      const changedApi = api?.baseUrl && api.baseUrl !== prev?.config.api?.baseUrl;
      const changedType = api?.type && api.type !== prev?.config.api?.type;
      const changedModels =
        JSON.stringify(personalModelIds ?? []) !==
        JSON.stringify(prev?.config.personalModelIds ?? []);
      if (prev && !changedApi && !changedType && !changedModels) continue;
      if (
        changedApi &&
        prev?.config.access?.type === "api-key" &&
        prev.config.access.piManaged &&
        !key
      )
        throw new Error("更换服务地址时，请重新填写 API Key");
      const builtin = pi.getModels(id)[0] ?? pi.getAllModels(id)[0];
      if (
        !doc.providers[id] &&
        builtin &&
        !personalModelIds?.length &&
        !api?.headers &&
        (!api?.baseUrl || api.baseUrl === builtin.baseUrl) &&
        (!api?.type || api.type === desktopEndpoint(builtin).type)
      )
        continue;
      const config = doc.providers[id] ?? newProvider(rule, pi);
      if (!config) {
        // 旧模板已下架且没有地址时保留未完成的设置，不阻断其他服务导入。
        if (key && !migrate) throw new Error("请先填写服务地址");
        keys.delete(id);
        continue;
      }
      if (changedApi) config.baseUrl = api.baseUrl!;
      if (changedType && api.type) config.api = apiNames[api.type];
      if (changedModels && prev) {
        const existing = new Map(config.models?.map((m) => [m.id, m]));
        config.models = (personalModelIds ?? []).map((id) => existing.get(id) ?? { id });
      }
      // Pi 对已有模型保留其原协议。用户明确切换协议时必须写入对应模型，单改提供商 api 不生效。
      if (changedType && config.api) {
        const native = pi.getModels(id);
        if (native[0] && native[0].api !== config.api) {
          const byId = new Map(
            config.models?.map((m) => [m.id, { ...m, api: config.api as string | undefined }]),
          );
          for (const m of native)
            if (!byId.has(m.id)) byId.set(m.id, modelDefinition(pi, id, m.id, config.api));
          config.models = [...byId.values()];
        }
      }
      doc.providers[id] = config;
    }
    const edits = update.models.toPersonalJSON();
    for (const { providerId, modelId, config } of [
      ...edits.providerModelRules,
      ...edits.manualProviderModelRules,
    ]) {
      if (
        (!Object.hasOwn(doc.providers, providerId) && !pi.getModel(providerId, modelId)) ||
        (migrate && before.has(providerId))
      )
        continue;
      if (["__proto__", "constructor", "prototype"].includes(modelId))
        throw new Error("无效的模型 ID");
      const contextWindow = config.properties?.contextWindow,
        maxTokens = config.optionSpecs?.maxOutputTokens?.max;
      const image = config.properties?.inputFormat?.supportsImage;
      if (!contextWindow && !maxTokens && image == null) continue;
      const provider = (doc.providers[providerId] ??= {});
      const values = {
        ...(contextWindow ? { contextWindow } : {}),
        ...(maxTokens ? { maxTokens } : {}),
        ...(image != null ? { input: image ? ["text", "image"] : ["text"] } : {}),
      };
      const custom = provider.models?.find((m) => m.id === modelId);
      if (custom) Object.assign(custom, values);
      else {
        const overrides = (provider.modelOverrides ??= {});
        overrides[modelId] = { ...overrides[modelId], ...values };
      }
    }
    const changed = JSON.stringify(doc) !== JSON.stringify(state.document);
    const temp = join(this.#dir, ".desktop-" + randomUUID() + ".json");
    try {
      if (changed) await atomicWritePrivateTextFile(temp, JSON.stringify(doc, null, 2));
      const candidate = changed ? await this.#runtime(temp) : pi;
      if (state.signature !== (await this.#signature()))
        throw new Error("Pi 配置已更新，请刷新后重试");
      for (const [id, key] of keys) {
        if (key) {
          if (migrate && candidate.hasConfiguredAuth(id)) continue;
          if (candidate.isUsingOAuth(id)) throw new Error("请先在 Pi 退出当前 OAuth 账号");
          await candidate.login(id, "api_key", { prompt: async () => key, notify: () => {} });
        } else if ((await pi.listCredentials()).some((c) => c.providerId === id))
          await pi.logout(id);
      }
      if (changed) await atomicWritePrivateTextFile(this.modelsPath, JSON.stringify(doc, null, 2));
      await atomicWritePrivateTextFile(this.#prefs, JSON.stringify(preferences(update), null, 2));
      this.#cached = undefined;
    } finally {
      if (changed) await unlink(temp).catch(() => {});
    }
  }
}
