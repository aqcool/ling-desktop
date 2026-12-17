import {
  lingProviderRefreshRegistryParamsSchema,
  type LingProviderRefreshRegistryResult,
} from "@ling/shared";
import { ProtocolRequestError, type LingProtocolAgentServerContext } from "./server-types.js";

/**
 * 让当前 Worker 重新读取自己的 Provider Config Store。
 *
 * 该请求不接收 Desktop Registry 快照，避免把远端 Environment 的 Provider 权威下沉到 Host。
 * 订阅登录不属于配置文件。Host 只附上已登录供应商 id，Worker 用它决定这些模型能否通过发送准入。
 * 执行入口在 ACK 前调用它，封住 修改配置或登录后存量 Worker 仍持有旧 Registry 的窗口。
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
  );
  return { refreshed: true };
}
