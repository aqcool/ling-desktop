import {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import type { GitRepositorySummary } from "@ling/shared";
import { Button } from "@/components/ui/button.js";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command.js";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover.js";
import { cn } from "@/components/lib/utils.js";
import {
  GitBranchCreateDialog,
  GitBranchSwitchAssistDialog,
} from "@/git-branch-switcher/GitBranchDialogs.js";
import { GitGraphDialog } from "@/git-graph/GitGraphDialog.js";
import { useGitBranchSwitcher } from "@/hooks/useGitBranchSwitcher.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import {
  matchesGitBranchSearch,
  resolveGitBranchTriggerLabel,
} from "@/git-branch-switcher/display.js";
import {
  isCoarseTouchDevice,
  shouldRestoreChatInputFocusAfterPickerClose,
} from "@/lib/pickerFocus.js";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  Ellipsis,
  Folder,
  GitBranchIcon,
  GitGraph,
  PlusIcon,
} from "lucide-react";
import { LoadingIcon } from "@/components/ui/spinner.js";

interface GitBranchSwitcherProps {
  workspacePath: string;
  gitSummary: GitRepositorySummary;
  dirtyFileCount: number;
  onRefreshGit: () => void;
  className?: string;
  triggerClassName?: string;
  renderTriggerLabel?: (label: string) => ReactNode;
  restoreFocusToTrigger?: boolean;
  popoverClassName?: string;
  branchListClassName?: string;
  markAsWorkspaceHeaderBranch?: boolean;
  compactForRemoteControl?: boolean;
  popoverSide?: "top" | "bottom" | "left" | "right";
  avoidPopoverCollisions?: boolean;
  showFooterActions?: boolean;
  draft?: {
    projectName: string;
    triggerRef: (button: HTMLButtonElement | null) => void;
    renderWorktreeAction: (close: () => void) => ReactNode;
  };
}

type GitBranchActionsHostProps = Pick<
  GitBranchSwitcherProps,
  "workspacePath" | "dirtyFileCount"
> & {
  onRefreshGit?: () => void;
  gitSummary?: GitRepositorySummary | null;
  children: ReactNode;
  scopeKey?: string;
};

const noopRefresh = () => {};

function useBranchController(props: Omit<GitBranchActionsHostProps, "children">) {
  const actions = useGitBranchSwitcher({
    workspacePath: props.workspacePath,
    scopeKey: props.scopeKey,
    currentBranchName: props.gitSummary?.branchName ?? null,
    headRefType: props.gitSummary?.headRefType ?? "branch",
    onRefreshGit: props.onRefreshGit ?? noopRefresh,
  });
  const [gitGraphDialogOpen, setGitGraphDialogOpen] = useState(false);
  const graphScope = JSON.stringify([props.scopeKey, props.workspacePath]);
  const [renderedGraphScope, setRenderedGraphScope] = useState(graphScope);
  if (renderedGraphScope !== graphScope) {
    setRenderedGraphScope(graphScope);
    setGitGraphDialogOpen(false);
  }
  return { ...actions, graphScope, gitGraphDialogOpen, setGitGraphDialogOpen };
}

type BranchController = ReturnType<typeof useBranchController>;
const BranchActionsContext = createContext<BranchController | null>(null);

// 操作状态属于会话宿主；入口卸载不能中断提交后的切换恢复或关闭已打开的图谱。
export function GitBranchActionsHost({ children, ...props }: GitBranchActionsHostProps) {
  const controller = useBranchController(props);
  return (
    <BranchActionsContext.Provider value={controller}>
      {children}
      {props.gitSummary ? (
        <GitBranchSwitcherView
          {...props}
          gitSummary={props.gitSummary}
          onRefreshGit={props.onRefreshGit ?? noopRefresh}
          controller={controller}
          mode="dialogs"
        />
      ) : null}
    </BranchActionsContext.Provider>
  );
}

export function HostedGitBranchSwitcher(
  props: GitBranchSwitcherProps & { onModalOpen?: () => void },
) {
  const controller = useContext(BranchActionsContext);
  const modalOpen = Boolean(
    controller &&
    (controller.createDialogOpen || controller.switchAssistStep || controller.gitGraphDialogOpen),
  );
  const setOpen = controller?.setOpen;
  const onModalOpen = props.onModalOpen;
  useEffect(() => {
    if (!modalOpen) return;
    setOpen?.(false);
    onModalOpen?.();
  }, [modalOpen, setOpen, onModalOpen]);
  return controller ? (
    <GitBranchSwitcherView {...props} controller={controller} mode="trigger" />
  ) : null;
}

export function GitBranchSwitcher(props: GitBranchSwitcherProps) {
  const controller = useBranchController(props);
  return <GitBranchSwitcherView {...props} controller={controller} mode="all" />;
}

function GitBranchSwitcherView({
  workspacePath,
  gitSummary,
  dirtyFileCount,
  controller,
  mode,
  className,
  triggerClassName,
  renderTriggerLabel,
  restoreFocusToTrigger = false,
  popoverClassName,
  branchListClassName,
  markAsWorkspaceHeaderBranch = false,
  compactForRemoteControl = false,
  popoverSide = "top",
  avoidPopoverCollisions = true,
  showFooterActions = true,
  draft,
}: GitBranchSwitcherProps & { controller: BranchController; mode: "all" | "trigger" | "dialogs" }) {
  const { intl, locale } = useLingIntl();
  const numberFormatter = useMemo(() => new Intl.NumberFormat(locale), [locale]);
  const commandListRef = useRef<HTMLDivElement | null>(null);
  const {
    gitGraphDialogOpen,
    setGitGraphDialogOpen,
    open,
    setOpen,
    createDialogOpen,
    setCreateDialogOpen,
    createBranchName,
    setCreateBranchName,
    commitMessage,
    setCommitMessage,
    commitError,
    switchAssistStep,
    switchAssistState,
    branchesResult,
    loadingBranches,
    mutationPending,
    switchBranch,
    createBranchAndSwitch,
    openSwitchCommitDialog,
    closeSwitchAssistDialog,
    commitAndSwitchBranch,
  } = controller;

  const TrailingIcon = popoverSide === "right" ? ChevronRightIcon : ChevronDownIcon;
  const isVisible = gitSummary.isGitAvailable && gitSummary.isRepository;
  const displayedCurrentBranchName = branchesResult?.currentBranchName ?? gitSummary.branchName;
  const triggerLabel = useMemo(
    () =>
      resolveGitBranchTriggerLabel({
        headRefType: gitSummary.headRefType,
        currentBranchName: displayedCurrentBranchName,
        detachedLabel: intl.formatMessage({ id: "git.head.detached" }),
        fallbackLabel: intl.formatMessage({ id: "git.branchSwitcher.label" }),
      }),
    [displayedCurrentBranchName, gitSummary.headRefType, intl],
  );
  const currentBranchDirtyLabel = useMemo(
    () =>
      dirtyFileCount > 0
        ? intl.formatMessage(
            { id: "git.branchSwitcher.currentDirty" },
            { count: numberFormatter.format(dirtyFileCount) },
          )
        : null,
    [dirtyFileCount, intl, numberFormatter],
  );
  const switchAssistCurrentBranchLabel = useMemo(() => {
    if (!switchAssistState) {
      return triggerLabel;
    }

    return resolveGitBranchTriggerLabel({
      headRefType: gitSummary.headRefType,
      currentBranchName: switchAssistState.currentBranchName,
      detachedLabel: intl.formatMessage({ id: "git.head.detached" }),
      fallbackLabel: intl.formatMessage({ id: "git.branchSwitcher.label" }),
    });
  }, [gitSummary.headRefType, intl, switchAssistState, triggerLabel]);
  const branchSearchFilter = useCallback(
    (value: string, search: string) => (matchesGitBranchSearch(value, search) ? 1 : 0),
    [],
  );

  useEffect(() => {
    if (!open || !branchesResult?.branches.length) {
      return;
    }

    const frameId = window.requestAnimationFrame(() => {
      const selectedItem =
        commandListRef.current?.querySelector<HTMLElement>('[data-branch-current="true"]') ?? null;
      selectedItem?.scrollIntoView({ block: "nearest" });
    });

    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [branchesResult, open]);

  const handleContentKeyDown = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Tab") {
      return;
    }

    const highlightedItem =
      event.currentTarget.querySelector<HTMLElement>(
        '[data-slot="command-item"][data-selected="true"]:not([data-disabled=true])',
      ) ??
      event.currentTarget.querySelector<HTMLElement>(
        '[data-slot="command-item"]:not([data-disabled=true])',
      );

    if (!highlightedItem) {
      return;
    }

    event.preventDefault();
    highlightedItem.click();
  }, []);

  if (!isVisible) {
    return null;
  }

  const showSearch = !draft || (branchesResult?.branches.length ?? 0) > 6;
  const actions = showFooterActions ? (
    <div className={cn("p-1", !draft && "border-t border-border")}>
      <Button
        type="button"
        variant="ghost"
        size="lg"
        className="w-full justify-start px-2 text-foreground hover:bg-menu-hover hover:text-foreground"
        disabled={mutationPending}
        onClick={() => {
          setOpen(false);
          setCreateDialogOpen(true);
        }}
      >
        <PlusIcon className="size-4 text-foreground-subtle" />
        {intl.formatMessage({
          id: "git.branchSwitcher.createAction",
        })}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="lg"
        className="w-full justify-start px-2 text-foreground hover:bg-menu-hover hover:text-foreground"
        onClick={() => {
          setOpen(false);
          setGitGraphDialogOpen(true);
        }}
      >
        <GitGraph className="size-4 text-foreground-subtle" />
        {intl.formatMessage({ id: "gitGraph.menuAction" })}
      </Button>
    </div>
  ) : null;

  return (
    <>
      {mode !== "dialogs" ? (
        <div
          data-workspace-header-branch={markAsWorkspaceHeaderBranch ? "true" : undefined}
          className={cn("flex items-center px-1 pt-2", className)}
        >
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size={"default"}
                disabled={mutationPending}
                title={draft || renderTriggerLabel ? triggerLabel : undefined}
                ref={draft?.triggerRef}
                data-testid={draft ? "composer-git-settings" : undefined}
                aria-label={intl.formatMessage({
                  id: "git.branchSwitcher.trigger.ariaLabel",
                })}
                className={cn(
                  "min-w-0 rounded-full text-ui-base/relaxed",
                  // Bugfix: 手机远控聊天页底部空间很窄，分支名会挤压输入工具栏；远控模式只保留图标入口。
                  compactForRemoteControl ? "size-8 px-0" : "max-w-full pl-3 pr-2",
                  triggerClassName,
                )}
              >
                <GitBranchIcon
                  data-branch-switcher-primary-icon="true"
                  className="size-4 text-foreground-subtle"
                />
                {!compactForRemoteControl ? (
                  <>
                    {renderTriggerLabel ? (
                      renderTriggerLabel(triggerLabel)
                    ) : (
                      <span className="min-w-0 max-w-25 truncate text-left">{triggerLabel}</span>
                    )}
                    {loadingBranches || mutationPending ? (
                      <LoadingIcon
                        data-branch-switcher-trailing-icon="true"
                        className="size-3.5 text-foreground-subtle"
                      />
                    ) : (
                      <TrailingIcon
                        data-branch-switcher-trailing-icon="true"
                        className="size-3.5 text-foreground-subtle"
                      />
                    )}
                  </>
                ) : null}
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align={popoverSide === "right" ? "end" : "start"}
              side={popoverSide}
              avoidCollisions={avoidPopoverCollisions}
              className={cn(
                "w-80 gap-0 bg-menu p-0",
                draft && "[&:has(button:hover)_[data-slot=command-item]]:bg-transparent",
                popoverClassName,
              )}
              onOpenAutoFocus={(event) => {
                event.preventDefault();
                if (isCoarseTouchDevice()) {
                  // 手机触控设备打开分支列表时，自动聚焦搜索框会拉起系统键盘遮挡列表。
                  // 移动端保留触发器焦点，用户需要搜索时再手动点输入框；桌面端继续自动进入搜索。
                  return;
                }

                const target = event.currentTarget;
                if (!(target instanceof HTMLElement)) {
                  return;
                }
                const searchInput = target.querySelector<HTMLElement>(
                  '[data-slot="command-input"]',
                );
                (
                  searchInput ?? target.querySelector<HTMLElement>('[data-slot="command"]')
                )?.focus();
              }}
              onCloseAutoFocus={(event) => {
                // 嵌套菜单交还焦点给触发按钮，避免迟到的输入框聚焦关闭再次打开的菜单。
                if (restoreFocusToTrigger) return;
                event.preventDefault();
                if (
                  !shouldRestoreChatInputFocusAfterPickerClose({
                    isCoarseTouchDevice: isCoarseTouchDevice(),
                  })
                ) {
                  return;
                }
                const input = document.querySelector<HTMLElement>('[data-testid="chat-input"]');
                input?.focus();
              }}
            >
              {draft ? (
                <div className="flex items-center gap-2 px-3 pt-0.5 text-ui-caption font-medium text-foreground-subtle">
                  <Folder className="size-3.5 shrink-0" />
                  <span className="min-w-0 flex-1 truncate" title={draft.projectName}>
                    {draft.projectName}
                  </span>
                  {actions ? (
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          className="text-foreground-subtle"
                          aria-label={intl.formatMessage({ id: "git.branchSwitcher.moreSettings" })}
                        >
                          <Ellipsis />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent side="right" align="start" className="w-48 bg-menu p-0">
                        {actions}
                      </PopoverContent>
                    </Popover>
                  ) : null}
                </div>
              ) : null}
              <Command
                tabIndex={draft && !showSearch ? 0 : undefined}
                className="bg-transparent p-0 text-foreground"
                filter={branchSearchFilter}
                onKeyDown={draft ? undefined : handleContentKeyDown}
              >
                {showSearch ? (
                  <CommandInput
                    autoFocus={Boolean(draft) && !isCoarseTouchDevice()}
                    placeholder={intl.formatMessage({
                      id: "git.branchSwitcher.searchPlaceholder",
                    })}
                    className="h-8"
                  />
                ) : null}
                <CommandList ref={commandListRef} className={cn("max-h-72", branchListClassName)}>
                  <CommandEmpty className="px-4 py-5 text-foreground-subtle">
                    {loadingBranches
                      ? intl.formatMessage({ id: "common.loading" })
                      : intl.formatMessage({ id: "git.branchSwitcher.empty" })}
                  </CommandEmpty>
                  <CommandGroup
                    heading={
                      draft
                        ? undefined
                        : intl.formatMessage({
                            id: "git.branchSwitcher.section.branches",
                          })
                    }
                    className={
                      draft
                        ? "pt-0"
                        : "space-y-0.5 p-1 **:[[cmdk-group-heading]]:px-3 **:[[cmdk-group-heading]]:py-2 **:[[cmdk-group-heading]]:text-ui-base **:[[cmdk-group-heading]]:font-medium **:[[cmdk-group-heading]]:text-foreground-subtle"
                    }
                  >
                    {(branchesResult?.branches ?? []).map((branch) => {
                      const isCurrent = branch.name === displayedCurrentBranchName;
                      return (
                        <CommandItem
                          key={branch.name}
                          value={branch.name}
                          data-checked={isCurrent ? "true" : undefined}
                          data-branch-current={isCurrent ? "true" : undefined}
                          disabled={mutationPending}
                          className={
                            draft
                              ? "gap-2 px-2 py-0.5 text-ui-base text-foreground"
                              : "items-start gap-3 rounded-lg px-3 py-2 text-ui-base"
                          }
                          onSelect={() => {
                            if (draft && isCurrent) setOpen(false);
                            else void switchBranch(branch.name);
                          }}
                        >
                          <GitBranchIcon
                            className={cn(
                              "text-foreground-subtle",
                              draft ? "size-3.5" : "mt-0.5 size-4",
                            )}
                          />
                          <div className="min-w-0 flex-1 flex flex-col gap-1 text-left">
                            <div
                              className={cn(
                                "truncate text-ui-base text-foreground",
                                !draft && "font-medium",
                              )}
                              title={branch.name}
                            >
                              {branch.name}
                            </div>
                            {isCurrent && currentBranchDirtyLabel ? (
                              <p className="pt-0.5 text-ui-base text-foreground-subtle">
                                {currentBranchDirtyLabel}
                              </p>
                            ) : null}
                          </div>
                        </CommandItem>
                      );
                    })}
                  </CommandGroup>
                </CommandList>
              </Command>
              {draft ? draft.renderWorktreeAction(() => setOpen(false)) : actions}
            </PopoverContent>
          </Popover>
        </div>
      ) : null}

      {mode !== "trigger" ? (
        <>
          <GitBranchCreateDialog
            open={createDialogOpen}
            branchName={createBranchName}
            mutationPending={mutationPending}
            onOpenChange={(nextOpen) => {
              setCreateDialogOpen(nextOpen);
              if (!nextOpen) {
                setCreateBranchName("");
              }
            }}
            onBranchNameChange={setCreateBranchName}
            onCancel={() => {
              setCreateDialogOpen(false);
              setCreateBranchName("");
            }}
            onSubmit={() => {
              void createBranchAndSwitch();
            }}
          />

          {/* 只隔离图谱实例，防止旧会话回包覆盖新图谱；不能重建聊天区。 */}
          <GitGraphDialog
            key={controller.graphScope}
            open={gitGraphDialogOpen}
            workspacePath={workspacePath}
            onOpenChange={setGitGraphDialogOpen}
          />

          <GitBranchSwitchAssistDialog
            step={switchAssistStep}
            state={switchAssistState}
            currentBranchLabel={switchAssistCurrentBranchLabel}
            commitMessage={commitMessage}
            commitError={commitError}
            mutationPending={mutationPending}
            onClose={closeSwitchAssistDialog}
            onOpenCommit={openSwitchCommitDialog}
            onCommitMessageChange={setCommitMessage}
            onSubmit={() => {
              void commitAndSwitchBranch();
            }}
          />
        </>
      ) : null}
    </>
  );
}
