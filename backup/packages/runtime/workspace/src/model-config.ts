import type { PiModelExecutionConfig, PiNetworkConfig, EnvRecord } from "@ling/adapters/model";

interface RuntimeExecutionConfigOptions {
  network?: PiNetworkConfig;
}

export function createRuntimePiModelExecutionConfig(
  env: EnvRecord = process.env,
  options: RuntimeExecutionConfigOptions = {},
): PiModelExecutionConfig {
  const network = normalizePiNetworkConfig(options.network);
  return {
    env,
    ...(network ? { network } : {}),
  };
}

function normalizePiNetworkConfig(
  network: PiNetworkConfig | undefined,
): PiNetworkConfig | undefined {
  if (!network?.caCertFile && !network?.httpProxy && !network?.noProxy) return undefined;
  return {
    ...(network.caCertFile ? { caCertFile: network.caCertFile } : {}),
    ...(network.httpProxy ? { httpProxy: network.httpProxy } : {}),
    ...(network.noProxy ? { noProxy: network.noProxy } : {}),
  };
}
