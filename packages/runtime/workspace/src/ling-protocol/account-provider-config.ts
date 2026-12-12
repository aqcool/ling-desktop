import {
  lingProviderRefreshRegistryParamsSchema,
  lingProviderUpdateAccountConfigParamsSchema,
  type LingProviderRefreshRegistryResult,
  type LingProviderUpdateAccountConfigResult,
} from "@ling/shared";
import { parseProcessAccountProviderConfigSnapshot } from "../app/process-provider-registry-runtime.js";
import {
  parseParams,
  ProtocolRequestError,
  type LingProtocolAgentServerContext,
} from "./server-types.js";

/**
 * 更新进程级 Account Provider Config。
 *
 * 该协议传 Account Overlay 与对应状态；API Key、JWT 和动态 Header 由请求期鉴权协议处理。
 */
export async function updateAccountProviderConfig(
  context: LingProtocolAgentServerContext,
  params: unknown,
): Promise<LingProviderUpdateAccountConfigResult> {
  const envelope = parseParams(lingProviderUpdateAccountConfigParamsSchema, params);
  const snapshot = parseProcessAccountProviderConfigSnapshot(envelope);
  if (!context.deps.syncAccountProviderConfig) {
    throw new ProtocolRequestError(-32018, "Account Provider Config runtime is not configured");
  }
  const changed = await context.deps.syncAccountProviderConfig(snapshot);
  return {
    receivedRevision: snapshot.revision,
    providerCount: snapshot.providers.keys().length,
    status: changed ? "received" : "unchanged",
  };
}

/**
 * 让当前 Worker 重新读取自己的 Personal/Account Config Store。
 *
 * 该请求不接收 Desktop Registry 快照，避免把远端 Environment 的 Provider 权威下沉到 Host。
 * 订阅登录不属于配置文件。Host 只附上已登录供应商 id，Worker 用它决定这些模型能否通过发送准入。
 * 执行入口在 ACK 前调用它，封住 Provisioning 或登录后存量 Worker 仍持有旧 Registry 的窗口。
 */
export async function refreshProviderRegistry(
  context: LingProtocolAgentServerContext,
  params: unknown,
): Promise<LingProviderRefreshRegistryResult> {
  const envelope = lingProviderRefreshRegistryParamsSchema.parse(params);
  if (!context.deps.refreshProviderRegistry) {
    throw new ProtocolRequestError(-32019, "Provider Registry refresh is not configured");
  }
  await context.deps.refreshProviderRegistry(
    envelope.reason,
    envelope.subscriptionAuthorizedProviderIds,
    envelope.subscriptionFastModels,
    envelope.subscriptionReasoningLevels,
  );
  return { refreshed: true };
}
