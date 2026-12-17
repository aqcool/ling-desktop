import { join } from "node:path";
import {
  NodeProviderConfigRuntime,
  PERSONAL_PROVIDER_CONFIG_FILE_NAME,
  type NodeProviderConfigRuntimeOptions,
} from "@ling/provider-node";
import { getAppConfigDir } from "../paths.js";

export type ProviderConfigRuntimeOptions = Omit<
  NodeProviderConfigRuntimeOptions,
  "personalFilePath"
> & {
  readonly personalFilePath?: string;
};

export function createProviderConfigRuntime(
  options: ProviderConfigRuntimeOptions,
): NodeProviderConfigRuntime {
  return new NodeProviderConfigRuntime({
    ...options,
    personalFilePath:
      options.personalFilePath ?? join(getAppConfigDir(), PERSONAL_PROVIDER_CONFIG_FILE_NAME),
  });
}

export type { NodeProviderConfigRuntime as ProviderConfigRuntime };
