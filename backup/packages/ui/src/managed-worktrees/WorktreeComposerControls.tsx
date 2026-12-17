import { ChevronDown, GitBranchIcon, Split } from "lucide-react";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import type { ManagedWorktreeStartRefs } from "@ling/shared";
import { TID_WORKTREE_TOGGLE } from "@ling/shared/test-ids";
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
import { HostedGitBranchSwitcher } from "@/GitBranchSwitcher.js";
import { resolveGitBranchTriggerLabel } from "@/git-branch-switcher/display.js";
import { useServices } from "@/hooks/useServices.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import { logger } from "@/logger.js";
import type { WorktreeSupport } from "./useWorktreeSupport.js";

const triggerClass =
  "min-w-0 max-w-60 shrink rounded-full px-2 text-foreground-subtle aria-expanded:bg-transparent aria-expanded:text-foreground-subtle";
const menuClass =
  "w-[16.5rem] max-w-[calc(100vw-2rem)] max-h-(--radix-popover-content-available-height) gap-0 bg-menu p-0 [app-region:no-drag]";

type DraftGitMenuProps = Pick<
  ComponentProps<typeof HostedGitBranchSwitcher>,
  "workspacePath" | "gitSummary" | "dirtyFileCount" | "onRefreshGit"
> & {
  projectId: string | null;
  projectName: string;
  support: WorktreeSupport;
  worktree: { ref: string | null } | null;
  onCheckedChange: (checked: boolean) => void;
  onSelect: (ref: string | null) => void;
};

export function DraftGitMenu({
  projectId,
  projectName,
  support,
  worktree,
  onCheckedChange,
  onSelect,
  ...git
}: DraftGitMenuProps) {
  const { intl } = useLingIntl();
  const [open, setOpen] = useState(false);
  // 切换模式会替换触发按钮。只在用户主动切换后恢复焦点，不抢新草稿的编辑焦点。
  const restoreFocus = useRef(false);
  const triggerRef = (button: HTMLButtonElement | null) => {
    if (button && restoreFocus.current) {
      restoreFocus.current = false;
      button.focus();
    }
  };
  if (!worktree || !projectId) {
    return (
      <HostedGitBranchSwitcher
        {...git}
        className="min-w-0 p-0"
        triggerClassName={triggerClass}
        popoverClassName={menuClass}
        branchListClassName="max-h-52"
        draft={{
          projectName,
          triggerRef,
          renderWorktreeAction: (close) =>
            support.visible ? (
              <div className="border-t border-border p-1">
                <Button
                  type="button"
                  variant="ghost"
                  data-testid={TID_WORKTREE_TOGGLE}
                  disabled={!support.available}
                  className="h-auto w-full justify-start gap-2 rounded-lg px-2 py-1 text-left whitespace-normal hover:bg-foreground/[0.065]"
                  onClick={() => {
                    close();
                    restoreFocus.current = true;
                    onCheckedChange(true);
                  }}
                >
                  <Split className="size-3.5" />
                  <span>
                    <span className="block text-ui-base leading-tight">
                      {intl.formatMessage({ id: "git.managedWorktree.toggle.label" })}
                    </span>
                    <span className="block text-ui-caption leading-tight text-foreground-subtle">
                      {intl.formatMessage({ id: "git.managedWorktree.toggle.tooltip" })}
                    </span>
                  </span>
                </Button>
              </div>
            ) : null,
        }}
      />
    );
  }
  const current = resolveGitBranchTriggerLabel({
    headRefType: git.gitSummary.headRefType,
    currentBranchName: git.gitSummary.branchName ?? null,
    detachedLabel: intl.formatMessage({ id: "git.head.detached" }),
    fallbackLabel: intl.formatMessage({ id: "git.branchSwitcher.label" }),
  });
  const label = intl.formatMessage(
    { id: "git.managedWorktree.draft" },
    { ref: worktree.ref ?? current },
  );
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          ref={triggerRef}
          className={triggerClass}
          title={label}
          data-worktree-branch-picker="true"
        >
          <Split className="size-4" />
          <span className="min-w-0 truncate">{label}</span>
          <ChevronDown className="size-3.5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent side="top" align="start" className={menuClass}>
        <WorktreeRefs
          projectId={projectId}
          current={current}
          selected={worktree.ref}
          onSelect={(ref) => {
            onSelect(ref);
            setOpen(false);
          }}
        />
        <div className="border-t border-border p-1">
          <Button
            type="button"
            variant="ghost"
            className="w-full justify-start gap-2"
            data-testid={TID_WORKTREE_TOGGLE}
            onClick={() => {
              setOpen(false);
              restoreFocus.current = true;
              onCheckedChange(false);
            }}
          >
            <GitBranchIcon />
            {intl.formatMessage({ id: "git.managedWorktree.useCurrent" })}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

// 只在菜单展开时加载起点，选择不会触发主目录 checkout。
function WorktreeRefs({
  projectId,
  current,
  selected,
  onSelect,
}: {
  projectId: string;
  current: string;
  selected: string | null;
  onSelect: (ref: string | null) => void;
}) {
  const { intl } = useLingIntl();
  const { managedWorktreeService } = useServices();
  const [refs, setRefs] = useState<ManagedWorktreeStartRefs | null>(null);
  useEffect(() => {
    if (!managedWorktreeService) return;
    let disposed = false;
    void managedWorktreeService.listStartRefs({ projectId }).then(
      (result) => {
        if (!disposed) setRefs(result);
      },
      (error: unknown) => logger.warn("[worktree] 读取分支候选失败", { error }),
    );
    return () => {
      disposed = true;
    };
  }, [managedWorktreeService, projectId]);
  const head = refs?.head;
  const label = head
    ? (head.branchName ??
      intl.formatMessage({ id: "git.managedWorktree.ref.detached" }, { sha: head.sha.slice(0, 7) }))
    : current;
  return (
    <Command>
      <CommandInput
        placeholder={intl.formatMessage({ id: "git.branchSwitcher.searchPlaceholder" })}
      />
      <CommandList className="max-h-60">
        <CommandEmpty>{intl.formatMessage({ id: "git.branchSwitcher.empty" })}</CommandEmpty>
        <CommandGroup heading={intl.formatMessage({ id: "git.managedWorktree.ref.title" })}>
          <CommandItem
            data-checked={selected === null || undefined}
            onSelect={() => onSelect(null)}
          >
            {intl.formatMessage({ id: "git.managedWorktree.ref.currentHead" }, { ref: label })}
          </CommandItem>
        </CommandGroup>
        {(["localBranches", "remoteBranches"] as const).map((group) =>
          refs?.[group].length ? (
            <CommandGroup
              key={group}
              heading={intl.formatMessage({ id: `git.managedWorktree.ref.${group}` })}
            >
              {refs[group].map((ref) => (
                <CommandItem
                  key={ref}
                  value={ref}
                  data-checked={ref === selected || undefined}
                  onSelect={() => onSelect(ref)}
                >
                  <span className="min-w-0 truncate font-mono text-ui-sm" title={ref}>
                    {ref}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null,
        )}
      </CommandList>
      <p className="border-t border-border p-2 text-ui-sm text-foreground-subtle">
        {intl.formatMessage({ id: "git.managedWorktree.ref.note" })}
      </p>
    </Command>
  );
}
