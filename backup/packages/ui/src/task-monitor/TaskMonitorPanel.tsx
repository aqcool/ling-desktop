import { useEffect, useMemo, useState, type ReactNode } from "react";
import { FileImage, FileText, GitCompare, Globe, Monitor, Plus, Server, X } from "lucide-react";
import { GitActionMenu } from "@/GitActionMenu.js";
import { GitBranchSwitcher } from "@/GitBranchSwitcher.js";
import { Button } from "@/components/ui/button.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import { isRemoteWorkspaceIdentity } from "@ling/shared";
import { buildMessageFileLinkTarget } from "@/components/ai-elements/message.js";
import type { SessionPaneProps } from "@/conversation/pane/paneSupport.js";
import type { ConversationStoreState } from "@/sessions/conversationProjectionStore.js";
import { TaskMonitorProgress } from "./TaskMonitorProgress.js";
import { MonitorContent } from "./TaskMonitor.js";
import { sessionResources, type MessageLocation, type Resource } from "./resources.js";

type PanelProps = {
  state: Pick<ConversationStoreState, "status" | "snapshot">;
  pane: Pick<
    SessionPaneProps,
    | "sessionId"
    | "workspacePath"
    | "workspaceIdentity"
    | "remoteSessionId"
    | "gitSummary"
    | "gitDirtyFileCount"
    | "gitWorktreeReviewSourceId"
    | "gitWorktreeChangeSummary"
    | "activeTaskChangeSummary"
    | "onRefreshGit"
    | "onOpenGitReview"
    | "onOpenBrowserUrl"
    | "onOpenFileLink"
  >;
  cwd: string;
  onClose: () => void;
  onAddSource?: () => void;
  onJump: (location: MessageLocation) => void;
};

const heading =
  "flex min-h-6 items-center justify-between text-ui-sm font-semibold text-foreground-subtle";
const tile = "grid size-4 shrink-0 place-items-center text-foreground-subtle [&_svg]:size-3.5";
const row =
  "flex h-[30px] w-full items-center gap-2 rounded-md text-left text-ui-caption enabled:hover:bg-hover focus-visible:outline-ring";

function Resources({
  title,
  items,
  open,
  action,
}: {
  title: string;
  items: Resource[];
  open: (item: Resource) => void;
  action?: ReactNode;
}) {
  const { intl } = useLingIntl();
  const [expanded, setExpanded] = useState(false);
  if (!items.length && action === undefined) return null;
  return (
    <section>
      <div className={heading}>
        <h3>{title}</h3>
        {action}
      </div>
      <div className="mt-1">
        {(expanded ? items : items.slice(0, 5)).map((item) => {
          const icon =
            item.type === "page" ? (
              <Globe />
            ) : /\.(png|svg|jpe?g|webp|gif|avif|bmp|heic)$/i.test(item.label) ? (
              <FileImage className="text-success" />
            ) : (
              <FileText />
            );
          const target =
            item.type === "page" ? item.url : item.type === "file" ? item.path : item.label;
          return (
            <button
              type="button"
              className={row}
              key={item.type === "message" ? item.key : target}
              title={target}
              onClick={() => open(item)}
            >
              <span className={tile} aria-hidden="true">
                {icon}
              </span>
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
        {!items.length && (
          <p className="text-ui-sm text-foreground-subtlest">
            {intl.formatMessage({ id: "monitor.none" })}
          </p>
        )}
        {items.length > 5 && (
          <button
            type="button"
            className="rounded-sm py-0.5 text-ui-sm text-foreground-subtle hover:text-foreground"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {intl.formatMessage(
              { id: expanded ? "monitor.less" : "monitor.more" },
              { count: String(items.length) },
            )}
          </button>
        )}
      </div>
    </section>
  );
}

function Environment({ pane, cwd, onClose }: Pick<PanelProps, "pane" | "cwd" | "onClose">) {
  const { intl, locale } = useLingIntl();
  const {
    gitSummary,
    workspaceIdentity,
    gitWorktreeChangeSummary: changes,
    onRefreshGit,
    onOpenGitReview,
  } = pane;
  const repo = gitSummary?.isGitAvailable && gitSummary.isRepository ? gitSummary : null;
  const remote = Boolean(
    pane.remoteSessionId || isRemoteWorkspaceIdentity(workspaceIdentity ?? ""),
  );
  return (
    <section>
      <div className={heading}>
        <h3>{intl.formatMessage({ id: "monitor.environment" })}</h3>
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          onClick={onClose}
          aria-label={intl.formatMessage({ id: "common.close" })}
          className="@min-[780px]/monitor:hidden"
        >
          <X />
        </Button>
      </div>
      <div className="mt-1.5">
        {repo && changes && (
          <button
            type="button"
            className={row}
            disabled={!onOpenGitReview}
            title={intl.formatMessage({ id: "monitor.changes" })}
            onClick={() => onOpenGitReview?.(pane.gitWorktreeReviewSourceId ?? undefined)}
          >
            <span className={tile}>
              <GitCompare />
            </span>
            <span className="font-mono tabular-nums text-diff-added">
              +{changes.added.toLocaleString(locale)}
            </span>
            <span className="font-mono tabular-nums text-diff-removed">
              −{changes.removed.toLocaleString(locale)}
            </span>
          </button>
        )}
        <div className={row} title={cwd}>
          <span className={tile}>{remote ? <Server /> : <Monitor />}</span>
          {intl.formatMessage({ id: remote ? "project.remote" : "project.local" })}
        </div>
        {repo && onRefreshGit && (
          <>
            <GitBranchSwitcher
              workspacePath={cwd}
              gitSummary={repo}
              dirtyFileCount={pane.gitDirtyFileCount ?? 0}
              onRefreshGit={onRefreshGit}
              restoreFocusToTrigger
              popoverSide="bottom"
              className="w-full min-w-0 p-0"
              triggerClassName="h-[30px] w-full justify-start gap-2 rounded-md px-0 text-ui-caption font-normal [&_[data-branch-switcher-primary-icon]]:size-4 [&_[data-branch-switcher-primary-icon]]:text-foreground-subtle"
              renderTriggerLabel={(label) => <span className="truncate">{label}</span>}
            />
            <GitActionMenu
              workspacePath={cwd}
              workspaceIdentity={workspaceIdentity}
              gitSummary={repo}
              activeTaskChangeSummary={pane.activeTaskChangeSummary}
              onRefreshGit={onRefreshGit}
              triggerLayout="status-row"
              className="h-[30px] [&_button]:h-[30px] [&_button]:px-0 [&_button]:text-ui-caption [&_button]:font-normal [&_svg]:size-4 [&_svg]:text-foreground-subtle"
            />
          </>
        )}
      </div>
    </section>
  );
}

export function TaskMonitorPanel({ pane, state, cwd, onJump, onAddSource, onClose }: PanelProps) {
  const { intl } = useLingIntl();
  const { snapshot, status } = state;
  const rows = status === "live" ? snapshot?.rows.window : undefined;
  const { outputs, pages, sources, completedGitTools } = useMemo(
    () => sessionResources(rows ?? [], cwd),
    [rows, cwd],
  );
  const { onRefreshGit, workspaceIdentity, remoteSessionId } = pane;
  // 文件监听会等待 60 秒，连续写入时统计会一直滞后。打开监控和工具结束时更新同一份 Git 快照。
  useEffect(() => {
    onRefreshGit?.();
  }, [onRefreshGit, cwd, workspaceIdentity, remoteSessionId, completedGitTools]);

  function open(item: Resource) {
    if (item.type === "page") pane.onOpenBrowserUrl?.(item.url);
    else if (item.type === "message") onJump(item.location);
    else
      pane.onOpenFileLink?.(
        buildMessageFileLinkTarget({
          path: item.path,
          href: item.path,
          label: item.label,
          workspacePath: pane.workspacePath,
          workspaceIdentity: pane.workspaceIdentity,
          workspaceRemoteSessionId: pane.remoteSessionId ?? undefined,
        }),
      );
  }
  return (
    <aside
      data-testid="task-monitor-panel"
      tabIndex={-1}
      aria-label={intl.formatMessage({ id: "taskNav.monitor" })}
      onKeyDown={(event) => {
        if (
          event.key === "Escape" &&
          !event.defaultPrevented &&
          event.currentTarget.contains(event.target as Node)
        ) {
          event.stopPropagation();
          onClose();
        }
      }}
      className="absolute right-3 top-2 z-20 max-h-[calc(100%-1rem)] w-[320px] max-w-[calc(100%-1.5rem)] shrink-0 self-start divide-y divide-border/70 overflow-x-hidden overflow-y-auto overscroll-contain rounded-xl border border-border/80 bg-background shadow-[0_2px_8px_rgb(0_0_0/0.10)] outline-none *:px-3 *:py-2 @min-[780px]/monitor:static @min-[780px]/monitor:z-auto @min-[780px]/monitor:my-2 @min-[780px]/monitor:mr-3"
    >
      <Environment pane={pane} cwd={cwd} onClose={onClose} />
      <MonitorContent state={state} pane={pane} />
      <Resources
        title={intl.formatMessage({ id: "monitor.outputs" })}
        items={outputs}
        open={open}
      />
      <Resources title={intl.formatMessage({ id: "monitor.browsing" })} items={pages} open={open} />
      <Resources
        title={intl.formatMessage({ id: "monitor.sources" })}
        items={sources}
        open={open}
        action={
          onAddSource ? (
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label={intl.formatMessage({ id: "monitor.addSource" })}
              onClick={onAddSource}
            >
              <Plus className="size-3.5" />
            </Button>
          ) : null
        }
      />
      {status === "live" && snapshot && <TaskMonitorProgress snapshot={snapshot} onJump={onJump} />}
    </aside>
  );
}
