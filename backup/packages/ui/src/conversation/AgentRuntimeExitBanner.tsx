import { ActionButton } from "@/components/ui/button.js";
import { memo, useCallback, useEffect, useState } from "react";
import type { LingAgentRuntimeExitedEvent } from "@ling/services";
import { resolveWorkspaceKey } from "@ling/shared";
import { useServices } from "@/hooks/useServices.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";

/**
 * 当前 workspace 的后台 runtime（app-server）最近一次意外退出。
 *
 * 崩溃时可能来不及写下终态，重连后由运行时投影回合和子代理状态。
 * 这里只显示通知，手机远控没有该事件。
 */
export function useAgentRuntimeExitNotice(target: {
  workspacePath: string;
  workspaceIdentity?: string;
}): { exit: LingAgentRuntimeExitedEvent | null; dismiss: () => void } {
  const { lingAgentService } = useServices();
  const [exit, setExit] = useState<LingAgentRuntimeExitedEvent | null>(null);
  // 与 services 发布事件时同一个口径：identity 优先，否则路径。
  const workspaceKey = resolveWorkspaceKey(target);
  useEffect(() => {
    setExit(null);
    const subscription = lingAgentService.onAgentRuntimeExited?.((event) => {
      if (event.workspaceKey === workspaceKey) setExit(event);
    });
    return () => subscription?.dispose();
  }, [workspaceKey, lingAgentService]);
  const dismiss = useCallback(() => setExit(null), []);
  return { exit, dismiss };
}

export interface AgentRuntimeExitBannerProps {
  exit: LingAgentRuntimeExitedEvent;
  onDismiss: () => void;
}

/**
 * 与 PendingCommandRecoveryBanner 同一种非阻断提示，只说明原因。重连失败时窗格换成订阅错误面板，
 * 横幅随它一起显示，「重新连接」用错误面板上的按钮，这里不再放第二个。
 */
export const AgentRuntimeExitBanner = memo(function AgentRuntimeExitBanner({
  exit,
  onDismiss,
}: AgentRuntimeExitBannerProps) {
  const { intl } = useLingIntl();
  return (
    <div
      role="status"
      data-testid="agent-runtime-exit-banner"
      data-exit-cause={exit.cause ?? "unknown"}
      className="mb-3 flex w-full shrink-0 flex-wrap items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-ui-base text-foreground backdrop-blur-md"
    >
      <p className="min-w-0 flex-1">
        {intl.formatMessage({
          id:
            exit.cause === "native_out_of_memory"
              ? "chat.runtimeExit.outOfMemory"
              : "chat.runtimeExit.generic",
        })}
      </p>
      <ActionButton
        type="button"
        className="shrink-0 rounded-md px-2 py-1 text-foreground-subtle hover:bg-hover"
        onClick={onDismiss}
      >
        {intl.formatMessage({ id: "chat.runtimeExit.dismiss" })}
      </ActionButton>
    </div>
  );
});
