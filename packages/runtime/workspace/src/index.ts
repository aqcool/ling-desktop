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
export * from "./auth-login.js";
export {
  inspectLingCustomCommand,
  listLingCustomCommands,
  loadLingCustomCommand,
} from "./custom-commands.js";
export type {
  InspectLingCustomCommandOptions,
  ListLingCustomCommandsOptions,
  LingCustomCommandInspection,
} from "./custom-commands.js";
export { createModelAdapter } from "./model-factory.js";
export type { CreateModelAdapterOptions } from "./model-factory.js";
export {
  createDefaultProviderEndpointRoutingPort,
  resolveProcessProviderEndpointRoutingPort,
} from "./provider-endpoint-routing.js";
export type {
  CreateDefaultProviderEndpointRoutingPortOptions,
  ResolveProcessProviderEndpointRoutingPortOptions,
} from "./provider-endpoint-routing.js";
export { startProcessProviderRegistryRuntime } from "./app/process-provider-registry-runtime.js";
export type { ProcessProviderRegistryRuntimeOptions } from "./app/process-provider-registry-runtime.js";
export {
  addLingPluginMarketplace,
  getLingPluginsOverview,
  installLingMarketplacePlugin,
  listLingPlugins,
  removeLingPluginMarketplace,
  resolveLingPlugins,
  setLingPluginEnabled,
  uninstallLingMarketplacePlugin,
  updateLingMarketplacePlugin,
  updateLingPluginMarketplace,
  validateLingPluginPath,
} from "./plugins.js";
export type {
  AddLingMarketplaceOptions,
  InstallLingMarketplacePluginOptions,
  ListLingPluginsOptions,
  RemoveLingMarketplaceOptions,
  ResolveLingPluginsOptions,
  SetLingPluginEnabledOptions,
  SetLingPluginEnabledResult,
  UninstallLingMarketplacePluginOptions,
  UpdateLingMarketplaceOptions,
  UpdateLingMarketplacePluginOptions,
  ValidateLingPluginPathOptions,
  LingAvailablePluginData,
  LingInstalledPluginData,
  LingMarketplaceSummaryData,
  LingMarketplaceUpdateData,
  LingPluginInstallData,
  LingPluginUpdateData,
  LingPluginsOverviewData,
} from "./plugins.js";
export { runLingProtocolAgent } from "./ling-protocol-entrypoint.js";
// Exposed for the CLI's --output-format stream-json: it needs the same event
// shape the protocol server emits, rather than inventing a second one.
export { mapSessionEvent } from "./ling-protocol/session-mapper.js";
export type { SessionTranscriptMessage, SessionTranscriptPart } from "./session-transcript.js";
export { listLingSessions, resolveLatestSession } from "./sessions.js";
export { inspectLingSkill, listLingSkills } from "./skills.js";
export type {
  InspectLingSkillOptions,
  ListLingSkillsOptions,
  LingSkillInspection,
} from "./skills.js";
// Exposed for the CLI's headless slash routing: it must decide "is this a real
// custom command?" with the *same* reserved-name gate the app facade's
// customCommandPromptResolver applies, or the two disagree and a reserved name
// reaches the model as literal prompt text. See prompt-command.ts.
export { isReservedLingSlashCommandName } from "./slash-command-surface.js";
export {
  grantWorkspaceHookTrust,
  inspectWorkspaceHookTrust,
  revokeWorkspaceHookTrustCli,
} from "./workspace-hook-trust-cli.js";
export type {
  WorkspaceHookTrustCliItem,
  WorkspaceHookTrustCliStatus,
  WorkspaceHookTrustCliTarget,
} from "./workspace-hook-trust-cli.js";

export {
  createOfficialPluginPreparation,
  type OfficialPluginPreparation,
} from "./app/bundled-plugins.js";
// 嵌入式调用复用产品请求装配，避免来源头与网络配置漂移。
export { createRuntimePiModelExecutionConfig } from "./model-config.js";
