// Bootstrap public API surface.

export * from "./app/create-app.js";
export type {
  ListLingSessionsOptions,
  PromptInput,
  ResolveLatestSessionOptions,
  ResumeOptions,
  RunLingProtocolAgentOptions,
  SendInputOptions,
  SendInputResult,
  SetLocaleResult,
  SteerTurnOptions,
  SubmitPromptOptions,
  UserPromptInput,
  LingApp,
  LingAppOptions,
  LingModelOption,
} from "./app/types.js";
export { createModelAdapter } from "./model-factory.js";
export type { CreateModelAdapterOptions } from "./model-factory.js";
export { startProcessProviderRegistryRuntime } from "./app/process-provider-registry-runtime.js";
export type { ProcessProviderRegistryRuntimeOptions } from "./app/process-provider-registry-runtime.js";
export { runLingProtocolAgent } from "./ling-protocol-entrypoint.js";
export { isReservedLingSlashCommandName } from "./slash-command-surface.js";

// 嵌入式调用复用产品请求装配，避免来源头与网络配置漂移。
export { createRuntimePiModelExecutionConfig } from "./model-config.js";
