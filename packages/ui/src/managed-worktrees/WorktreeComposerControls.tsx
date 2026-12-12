import { ChevronRight, Ellipsis, GitBranchIcon, GitFork } from "lucide-react";
import { useEffect, useState, type ComponentProps } from "react";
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
import { Switch } from "@/components/ui/switch.js";
import { HostedGitBranchSwitcher } from "@/GitBranchSwitcher.js";
import { resolveGitBranchTriggerLabel } from "@/git-branch-switcher/display.js";
import { useServices } from "@/hooks/useServices.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import { logger } from "@/logger.js";
import type { WorktreeSupport } from "./useWorktreeSupport.js";

const rowClass =
  "flex h-8 w-full items-center justify-start gap-2 rounded-lg px-2 text-ui-base hover:bg-menu-hover";

type DraftGitMenuProps = Pick<
  ComponentProps<typeof HostedGitBranchSwitcher>,
  "workspacePath" | "gitSummary" | "dirtyFileCount" | "onRefreshGit"
> & {
  projectId: string | null;
  support: WorktreeSupport;
  worktree: { ref: string | null } | null;
  onCheckedChange: (checked: boolean) => void;
  onSelect: (ref: string | null) => void;
};

export function DraftGitMenu({
  projectId,
  support,
  worktree,
  onCheckedChange,
  onSelect,
  ...git
}: DraftGitMenuProps) {
  const { intl } = useLingIntl();
  const [open, setOpen] = useState(false);
  const title = intl.formatMessage({ id: "git.branchSwitcher.moreSettings" });
  const branch = intl.formatMessage({ id: "git.branchSwitcher.label" });
  const current = resolveGitBranchTriggerLabel({
    headRefType: git.gitSummary.headRefType,
    currentBranchName: git.gitSummary.branchName ?? null,
    detachedLabel: intl.formatMessage({ id: "git.head.detached" }),
    fallbackLabel: branch,
  });
  const branchRow = (label: string) => (
    <>
      <span>{branch}</span>
      <span className="ml-auto min-w-0 truncate text-foreground-subtle">{label}</span>
    </>
  );
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-md"
          data-testid="composer-git-settings"
          className="relative rounded-full text-foreground-subtle data-[state=open]:bg-menu-hover"
          aria-label={title}
          title={title}
        >
          <Ellipsis className="size-4" />
          {worktree ? (
            <span
              aria-hidden="true"
              className="absolute top-0.5 right-0.5 size-1.5 rounded-full bg-brand"
            />
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent side="top" align="end" className="w-64 gap-0.5 rounded-2xl bg-menu p-1.5">
        <div className="px-2 py-1 text-ui-sm font-medium text-foreground-subtle">{title}</div>
        {support.visible ? (
          <label
            className={rowClass}
            title={intl.formatMessage({ id: "git.managedWorktree.toggle.tooltip" })}
          >
            <GitFork className="size-4" />
            {intl.formatMessage({ id: "git.managedWorktree.toggle.label" })}
            <Switch
              className="ml-auto"
              size="sm"
              data-testid={TID_WORKTREE_TOGGLE}
              checked={!!worktree}
              disabled={!support.available}
              onCheckedChange={onCheckedChange}
            />
          </label>
        ) : null}
        {worktree && projectId ? (
          <Popover>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                data-worktree-branch-picker="true"
                className={rowClass}
              >
                <GitBranchIcon className="size-4" />
                {branchRow(worktree.ref ?? current)}
                <ChevronRight className="size-3.5 text-foreground-subtle" />
              </Button>
            </PopoverTrigger>
            <PopoverContent
              side="right"
              align="end"
              className="w-72 gap-0 overflow-hidden bg-menu p-0"
            >
              <WorktreeRefs
                projectId={projectId}
                current={current}
                selected={worktree.ref}
                onSelect={(ref) => {
                  onSelect(ref);
                  setOpen(false);
                }}
              />
            </PopoverContent>
          </Popover>
        ) : (
          <HostedGitBranchSwitcher
            {...git}
            restoreFocusToTrigger
            onModalOpen={() => setOpen(false)}
            className="w-full p-0"
            triggerClassName={rowClass}
            renderTriggerLabel={branchRow}
            popoverSide="right"
            popoverClassName="w-72 rounded-2xl"
            branchListClassName="max-h-60"
          />
        )}
      </PopoverContent>
    </Popover>
  );
}

// 只在子菜单展开时加载起点，选择不会触发主目录 checkout。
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
