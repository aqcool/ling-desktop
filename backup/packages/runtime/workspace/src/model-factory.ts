// Model factory - creates model adapter with config

import { PiModelAdapter, type PiModelExecutionConfig, type EnvRecord } from "@ling/adapters/model";
import type { Logger, ModelRelayPort, ModelStatusSink } from "@ling/contracts";

interface CreateModelAdapterBaseOptions {
  env?: EnvRecord;
  logger?: Logger;
  modelIoDir?: string;
  modelIoFullRetentionEnabled?: boolean;
  streamIdleTimeoutMs?: number;
  statusSink?: ModelStatusSink;
  modelRelay?: ModelRelayPort;
}

export type CreateModelAdapterOptions = CreateModelAdapterBaseOptions & {
  executionConfig: PiModelExecutionConfig;
};

export function createModelAdapter(options: CreateModelAdapterOptions): PiModelAdapter {
  if (!options.executionConfig) {
    throw new Error("createModelAdapter requires executionConfig");
  }
  return new PiModelAdapter({
    ...options.executionConfig,
    debugDir: options.modelIoDir,
    env: options.env,
    logger: options.logger,
    modelIoFullRetentionEnabled: options.modelIoFullRetentionEnabled,
    streamIdleTimeoutMs: options.streamIdleTimeoutMs,
    statusSink: options.statusSink,
    modelRelay: options.modelRelay,
  });
}
