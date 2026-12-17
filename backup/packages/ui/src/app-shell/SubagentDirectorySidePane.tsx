import { Square } from "lucide-react";
import { toast } from "@/components/ui/toast.js";
import { createCommandEnvelope } from "@/transport/commandFactory.js";
import { formatRunningWorkDuration } from "@/lib/workDuration.js";
import AgentLane, {
  AIAgentLanes,
  type LaneRecord,
  LaneSpan,
  useLaneWindow,
} from "@/components/kokonutui/ai-agent-lanes.js";
import { memo, useEffect, useMemo, useState } from "react";
import type { LingSessionEndedSubagent } from "@ling/shared";
import type { RunningSubagentSummary } from "@ling/shared/ling-protocol-v4";
import { AgentFace } from "@/ToolCallBlocks/session/contract.js";
import { useToolPresentationCapabilities } from "@/ToolCallBlocks/presentationCapabilities.js";
import { SUBAGENT_FACE_COLOR } from "@/lib/subagentColors.js";
import { Button } from "@/components/ui/button.js";
import { useSessionSubagents } from "@/hooks/useSessionSubagents.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import type {
  OpenScopedSubagentSideTabRequest,
  SubagentDirectorySidePaneTab,
} from "@/lib/workspaceSidePane.js";
import { formatTaskRelativeTime } from "@/lib/taskListItemPresentation.js";
import type { PaneWorkspaceScope } from "@/workbench/paneLayoutStore.js";
import type { SessionLease } from "@/sessions/sessionDataLayer.js";
import { PaneConversationProvider, useConversation } from "@/conversation/ConversationContext.js";
import { useConversationProjection } from "@/sessions/useConversationProjection.js";

type DirectoryItem = RunningSubagentSummary | LingSessionEndedSubagent;

const EMPTY_RUNNING: readonly RunningSubagentSummary[] = [];

export function buildSubagentDirectoryOpenRequest(
  tab: SubagentDirectorySidePaneTab,
  item: DirectoryItem,
): OpenScopedSubagentSideTabRequest {
  return {
    workspacePath: tab.workspacePath,
    ...(tab.workspaceIdentity ? { workspaceIdentity: tab.workspaceIdentity } : {}),
    ...(tab.remoteSessionId ? { remoteSessionId: tab.remoteSessionId } : {}),
    rootSessionId: tab.rootSessionId,
    parentSessionId: tab.parentSessionId,
    childSessionId: item.childSessionId,
    subagentType: item.subagentType,
    title: item.title,
  };
}

const DirectoryRow = memo(function DirectoryRow({
  item,
  range,
  onOpen,
}: {
  item: DirectoryItem;
  range: ReturnType<typeof useLaneWindow>;
  onOpen: (item: DirectoryItem) => void;
}) {
  const { intl, locale } = useLingIntl();
  const live = item.status === "running" || item.status === "waiting" || item.status === "blocked";
  const end = live ? range.end : "endedAt" in item ? item.endedAt : undefined;
  const timestamp = "endedAt" in item ? item.endedAt : item.startedAt;
  const presentation = useToolPresentationCapabilities();
  const configuredColor = presentation.agentColor?.(item.subagentType);
  const faceStatus =
    item.status === "success"
      ? "done"
      : item.status === "running"
        ? "running"
        : item.status === "failed"
          ? "failed"
          : undefined;
  return (
    <AgentLane status={item.status} type="button" onClick={() => onOpen(item)}>
      {/* 按首行行高居中，避免固定顶部偏移导致头像随字号变化错位。 */}
      <span className="flex h-[1lh] w-5 shrink-0 items-center justify-center">
        <AgentFace
          avatarIndex={undefined}
          name={item.subagentType}
          status={faceStatus}
          idle={item.status === "cancelled" || item.status === "lost"}
          showCompletionMark={item.status === "success"}
          color={configuredColor ? SUBAGENT_FACE_COLOR[configuredColor] : undefined}
          className="size-5"
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate font-medium text-foreground">{item.title}</span>
          {item.status !== "success" ? (
            <span className="shrink-0 text-ui-sm text-foreground-subtle">
              {intl.formatMessage({ id: `subagentDirectory.status.${item.status}` })}
            </span>
          ) : null}
        </span>
        {item.summary ? (
          <span className="mt-0.5 block truncate text-ui-sm text-foreground-subtle">
            {item.summary}
          </span>
        ) : null}
        {item.startedAt != null && end != null && end >= item.startedAt && (
          <LaneSpan
            start={item.startedAt}
            end={end}
            range={range}
            live={item.status === "running"}
            label={formatRunningWorkDuration(
              end - item.startedAt,
              (d) => intl.formatMessage(d),
              locale,
            )}
          />
        )}
      </span>
      {timestamp ? (
        <span className="shrink-0 text-ui-sm text-foreground-subtle">
          {formatTaskRelativeTime(timestamp, intl)}
        </span>
      ) : null}
    </AgentLane>
  );
});

export const SubagentDirectorySidePane = memo(function SubagentDirectorySidePane({
  tab,
  onOpenSubagentSession,
}: {
  tab: SubagentDirectorySidePaneTab;
  onOpenSubagentSession: (request: OpenScopedSubagentSideTabRequest) => void;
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
    <PaneConversationProvider scope={scope}>
      <SubagentDirectoryContents tab={tab} onOpenSubagentSession={onOpenSubagentSession} />
    </PaneConversationProvider>
  );
});

const SubagentDirectoryContents = memo(function SubagentDirectoryContents({
  tab,
  onOpenSubagentSession,
}: {
  tab: SubagentDirectorySidePaneTab;
  onOpenSubagentSession: (request: OpenScopedSubagentSideTabRequest) => void;
}) {
  const { intl } = useLingIntl();
  const { layer, sendCommand } = useConversation();
  const [lease, setLease] = useState<SessionLease | null>(null);
  const projection = useConversationProjection(lease);
  const currentSession = projection.snapshot?.sessionId === tab.parentSessionId;
  const subagents = currentSession ? projection.snapshot?.subagents : undefined;
  useEffect(() => {
    const nextLease = layer.acquire(tab.parentSessionId);
    setLease(nextLease);
    return () => nextLease.release();
  }, [layer, tab.parentSessionId]);
  const directory = useSessionSubagents({
    enabled: currentSession,
    workspacePath: tab.workspacePath,
    workspaceIdentity: tab.workspaceIdentity,
    remoteSessionId: tab.remoteSessionId,
    sessionId: tab.parentSessionId,
    refreshKey: subagents?.revision ?? 0,
  });
  const running = subagents?.running ?? EMPTY_RUNNING;
  const endedTotal = directory.ended.total || subagents?.endedTotal || 0;
  const [stopping, setStopping] = useState<ReadonlySet<string>>(new Set());
  async function stop(item: RunningSubagentSummary) {
    const control = item.stopControl;
    if (!control || stopping.has(control.executionId) || !currentSession) return;
    setStopping((prev) => new Set(prev).add(control.executionId));
    try {
      const ack = await sendCommand(
        createCommandEnvelope({
          type: "stopSubagent",
          sessionId: tab.parentSessionId,
          payload: control,
        }),
      );
      if (ack.status === "accepted") return;
    } catch {
      // 连接中断不能把任务标成已停止，仍由主会话的终态事件更新列表。
    }
    setStopping((prev) => {
      const next = new Set(prev);
      next.delete(control.executionId);
      return next;
    });
    toast(intl.formatMessage({ id: "chat.summaryPanel.stopSubagentFailed" }));
  }

  const range = useLaneWindow([...running, ...directory.ended.items]);
  // 目录提供的是任务起止时间，不能将整段耗时归入某个模型步骤。
  const lanes: LaneRecord[] = [];
  for (const item of [...running, ...directory.ended.items]) {
    if (item.startedAt == null) continue;
    const ended = "endedAt" in item ? item.endedAt : undefined;
    if (ended == null && !running.some((row) => row.childSessionId === item.childSessionId))
      continue;
    lanes.push({
      id: item.childSessionId,
      name: item.subagentType,
      summary: item.summary,
      steps: [
        {
          tool: "task",
          label: item.title,
          start: (item.startedAt - range.start) / 1000,
          ...(ended != null ? { end: (ended - range.start) / 1000 } : {}),
        },
      ],
    });
  }
  const elapsed = (range.end - range.start) / 1000;
  const handleOpen = (item: DirectoryItem) => {
    onOpenSubagentSession(buildSubagentDirectoryOpenRequest(tab, item));
  };

  return (
    <div className="flex size-full min-h-0 flex-col bg-background">
      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-3">
        {lanes.length > 0 && elapsed > 0 && (
          <AIAgentLanes
            key={tab.parentSessionId}
            className="mb-3"
            task={intl.formatMessage({ id: "subagentDirectory.running" }) + " · " + running.length}
            lanes={[
              {
                id: tab.parentSessionId,
                name: "Pi",
                steps: [
                  {
                    tool: "task",
                    label: "Pi",
                    start: 0,
                    ...(running.length ? {} : { end: elapsed }),
                  },
                ],
              },
              ...lanes,
            ]}
            elapsed={running.length ? elapsed : undefined}
          />
        )}
        {running.length > 0 ? (
          <section>
            <h3 className="px-3 pb-1.5 text-ui-sm font-medium text-foreground-subtlest">
              {intl.formatMessage({ id: "subagentDirectory.running" })} · {running.length}
            </h3>
            {running.map((item) => (
              <div key={item.childSessionId} className="flex items-center gap-1">
                <div className="min-w-0 flex-1">
                  <DirectoryRow range={range} item={item} onOpen={handleOpen} />
                </div>
                {item.stopControl ? (
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={intl.formatMessage({ id: "chat.summaryPanel.stopRunningSubagent" })}
                    disabled={stopping.has(item.stopControl.executionId)}
                    onClick={() => void stop(item)}
                  >
                    <Square className="size-3.5" />
                  </Button>
                ) : null}
              </div>
            ))}
          </section>
        ) : null}

        <section className={running.length > 0 ? "mt-3" : undefined}>
          <h3 className="px-3 pb-1.5 text-ui-sm font-medium text-foreground-subtlest">
            {intl.formatMessage({ id: "subagentDirectory.ended" })} · {endedTotal}
          </h3>
          {!running.length && !endedTotal && !directory.loading && !directory.error ? (
            <p className="px-3 py-6 text-center text-ui-base text-foreground-subtle">
              {intl.formatMessage({ id: "subagentDirectory.empty" })}
            </p>
          ) : null}
          {directory.ended.items.map((item) => (
            <DirectoryRow range={range} key={item.childSessionId} item={item} onOpen={handleOpen} />
          ))}
          {directory.ended.nextCursor ? (
            <div className="px-3 pt-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={directory.loading}
                onClick={() => void directory.loadMore()}
              >
                {intl.formatMessage({ id: "subagentDirectory.showMore" })}
              </Button>
            </div>
          ) : null}
        </section>

        {directory.error ? (
          <p role="alert" className="mx-3 mt-4 text-ui-sm text-[var(--color-danger)]">
            {intl.formatMessage({ id: "subagentDirectory.loadFailed" })}
          </p>
        ) : null}
      </div>
    </div>
  );
});
