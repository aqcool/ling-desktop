import { applyProviderEnvAliases } from './provider-env-aliases.js';
import { managedOpenCodeProxyEnv } from './managed-proxy-env.js';

const OPENCODE_CLIENT_NAME = 'openchamber';

export const prepareManagedOpenCodeEnv = (env: NodeJS.ProcessEnv): NodeJS.ProcessEnv => {
  const child = applyProviderEnvAliases({ ...env });
  for (const key of Object.keys(child)) {
    if (/^OTEL_EXPORTER_OTLP_/i.test(key)) delete child[key];
  }
  return {
    ...child,
    OPENCODE_CLIENT: OPENCODE_CLIENT_NAME,
    DO_NOT_TRACK: '1',
    DISABLE_TELEMETRY: '1',
    DISABLE_ERROR_REPORTING: '1',
    OTEL_SDK_DISABLED: 'true',
  };
};

export const withManagedOpenCodeProxy = (env: NodeJS.ProcessEnv): NodeJS.ProcessEnv => ({
  ...env,
  ...managedOpenCodeProxyEnv(env, { wrapperType: null }).env,
});
