import { ProviderConfigMap, ProviderTemplateMap, type ModelConfigRules } from "./config/index.js";

export interface ProviderSource<TSnapshot> {
  read(): Promise<TSnapshot>;
  onDidChange(listener: (reason: string) => void): () => void;
}

export interface ProviderConfigSnapshot {
  readonly revision: string;
  readonly lingBuiltinRevision: string;
  readonly personalRevision: string;
  readonly lingBuiltinProviders: ProviderConfigMap;
  readonly lingBuiltinProviderTemplates: ProviderTemplateMap;
  readonly personalProviders: ProviderConfigMap;
  readonly lingBuiltinModelRules: ModelConfigRules;
  readonly personalModels: ModelConfigRules;
  readonly personalProviderOrder?: readonly string[];
}
