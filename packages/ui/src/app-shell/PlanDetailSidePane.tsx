import AIPlan, { planSteps } from "@/components/kokonutui/ai-plan.js";
import { memo, useEffect, useMemo, useState } from "react";
import type { MessageFileLinkTarget } from "@/components/ai-elements/message.js";
import { MessageResponse } from "@/components/ai-elements/message.js";
import type { CodeViewerSource } from "@/lib/codeViewer.js";
import { DEFAULT_CODE_PREVIEW_SETTINGS } from "@/lib/codePreviewSettings.js";
import { extractPlanToolCallContent } from "@/lib/planToolCall.js";
import type { PlanDetailSidePaneTab } from "@/lib/workspaceSidePane.js";
import { useLingStoreWithDefault } from "@/store/StoreProvider.js";
import type { SessionLease } from "@/sessions/sessionDataLayer.js";
import { toolCallRowToLegacyNode } from "@/conversation/toolCallRowAdapter.js";
import { useConversationProjection } from "@/sessions/useConversationProjection.js";
import { useConversation, PaneConversationProvider } from "@/conversation/ConversationContext.js";
import type { PaneWorkspaceScope } from "@/workbench/paneLayoutStore.js";

const PlanDetailContent = memo(function PlanDetailContent({
  tab,
  onOpenBrowserUrl,
  onOpenCodeViewer,
  onOpenFileLink,
}: {
  tab: PlanDetailSidePaneTab;
  onOpenBrowserUrl?: (url: string) => void;
  onOpenCodeViewer?: (source: CodeViewerSource) => void;
  onOpenFileLink?: (target: MessageFileLinkTarget) => void;
}) {
  const { layer } = useConversation();
  const [lease, setLease] = useState<SessionLease | null>(null);
  const [lastMarkdown, setLastMarkdown] = useState(tab.markdown);
  const theme = useLingStoreWithDefault((state) => state.theme, "system");
  const codePreviewSettings = useLingStoreWithDefault(
    (state) => state.codePreviewSettings,
    DEFAULT_CODE_PREVIEW_SETTINGS,
  );

  useEffect(() => {
    const nextLease = layer.acquire(tab.parentSessionId);
    setLease(nextLease);
    return () => nextLease.release();
  }, [layer, tab.parentSessionId]);
  const state = useConversationProjection(lease);

  const liveMarkdown = useMemo(() => {
    const row = state.snapshot?.rows.window.find(
      (candidate) => candidate.kind === "toolCall" && candidate.toolCallId === tab.toolCallId,
    );
    if (!row || row.kind !== "toolCall") return undefined;
    const node = toolCallRowToLegacyNode(row);
    return extractPlanToolCallContent(node.toolCall, tab.workspacePath).markdown;
  }, [state.snapshot, tab.toolCallId, tab.workspacePath]);

  useEffect(() => {
    if (liveMarkdown) setLastMarkdown(liveMarkdown);
  }, [liveMarkdown]);
  useEffect(() => {
    if (tab.markdown) setLastMarkdown(tab.markdown);
  }, [tab.markdown]);

  const markdown = liveMarkdown ?? lastMarkdown;
  return (
    <div
      data-plan-detail-tool-call-id={tab.toolCallId}
      className="h-full min-h-0 overflow-y-auto bg-background px-4 py-4"
    >
      <AIPlan className="mx-auto w-full max-w-4xl p-4">
        <MessageResponse
          className={`min-w-0 break-words text-foreground ${planSteps}`}
          workspacePath={tab.workspacePath}
          theme={theme}
          codePreviewSettings={codePreviewSettings}
          onOpenCodeViewer={onOpenCodeViewer}
          onOpenFileLink={onOpenFileLink}
          onOpenExternalUrl={onOpenBrowserUrl}
        >
          {markdown}
        </MessageResponse>
      </AIPlan>
    </div>
  );
});

export const PlanDetailSidePane = memo(function PlanDetailSidePane({
  tab,
  onOpenBrowserUrl,
  onOpenCodeViewer,
  onOpenFileLink,
}: {
  tab: PlanDetailSidePaneTab;
  onOpenBrowserUrl?: (url: string) => void;
  onOpenCodeViewer?: (source: CodeViewerSource) => void;
  onOpenFileLink?: (target: MessageFileLinkTarget) => void;
}) {
  const scope = useMemo<PaneWorkspaceScope>(
    () => ({
      workspacePath: tab.workspacePath,
      ...(tab.workspaceIdentity ? { workspaceIdentity: tab.workspaceIdentity } : {}),
      ...(tab.remoteSessionId ? { remoteSessionId: tab.remoteSessionId } : {}),
    }),
    [tab.remoteSessionId, tab.workspaceIdentity, tab.workspacePath],
  );

  return (
    // provider 接口已收敛为仅按 scope 做连接路由，不再接受
    // isShellWorkspace 参数；side pane 不需要额外的 shell 身份分支。
    <PaneConversationProvider scope={scope}>
      <PlanDetailContent
        tab={tab}
        onOpenBrowserUrl={onOpenBrowserUrl}
        onOpenCodeViewer={onOpenCodeViewer}
        onOpenFileLink={onOpenFileLink}
      />
    </PaneConversationProvider>
  );
});
