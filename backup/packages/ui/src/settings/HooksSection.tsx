import { usePluginSources } from "@/hooks/usePluginSources.js";
import {
  SettingsScopeDeviceProvider,
  SettingsScopeBlockedNotice,
  resolveSettingsScopeBlock,
  useSettingsScope,
  useSettingsScopeForm,
} from "@/settings-scope/index.js";
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import type { Hook, HookConfig } from "@ling/shared";
import type { IHooksService } from "@ling/services";
import { Button } from "@/components/ui/button.js";
import { toast } from "@/components/ui/toast.js";
import { useConfirmDialog } from "@/hooks/useConfirmDialog.js";
import { useConfigWorkspaceServicesResolution as useWorkspaceServicesResolution } from "@/workspace-config-catalog/index.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import { invalidateDeferredDraftSessionForRuntimeChange } from "@/lib/lingDraftSkillInvalidation.js";
import { useHooksStore } from "@/store/hooksStore.js";
import { HookForm } from "./HookForm.js";
import { SettingsBreadcrumbReporter } from "@/settings/SettingsHeaderBreadcrumb.js";
import { SettingsSearchInput } from "@/settings/SettingsSearchInput.js";
import { SettingsResourceHeaderActions } from "@/settings/SettingsResourceHeaderActions.js";
import { HooksList, type HookScope } from "./HooksList.js";
import { PluginScopeMenu } from "@/settings/PluginScopeMenu.js";
import { PluginLoadingState, PluginSearchEmptyState } from "@/settings/PluginInstallEmptyState.js";

interface HooksSectionProps {
  workspacePath?: string | null;
  workspaceIdentity?: string;
  /** 导航意图指定的范围（项目 page scope key）。 */
  initialScopeKey?: string;
}
/**
 * Hook 读写目标只由选中的 Scope 条目决定。
 * Bug 根因：选中本地项目（无 identity）时曾用 `??` 回退到活动聊天工作区的 identity，
 * 活动工作区是远端时就把本机路径配上远端身份发往 Source Server，远端 `mkdir '/Users'` 报 EACCES。
 * User Scope 使用 Scope 菜单选中设备的「用户」锚点（本机项目 / 设备 home），不再跟随当前 workspace。
 */
export function resolveHookScopeTarget(
  selectedWorkspace: { workspacePath: string; workspaceIdentity?: string } | undefined,
  userTarget: { workspacePath: string } | null | undefined,
): { workspacePath: string | null | undefined; workspaceIdentity: string | undefined } {
  return selectedWorkspace
    ? {
        workspacePath: selectedWorkspace.workspacePath,
        workspaceIdentity: selectedWorkspace.workspaceIdentity,
      }
    : { workspacePath: userTarget?.workspacePath, workspaceIdentity: undefined };
}

export function HooksSection({
  workspacePath,
  workspaceIdentity,
  initialScopeKey,
}: HooksSectionProps) {
  const { intl } = useLingIntl();
  const confirmDialog = useConfirmDialog();
  const hooksState = useHooksStore();
  const [query, setQuery] = useState("");
  // Scope 状态唯一 owner：默认选中当前 workspace 所在设备的「用户」；远端「用户」经 source-settings。
  const scope = useSettingsScope({ workspacePath, workspaceIdentity, initialScopeKey });
  // 表单归属打开它的设备（hook 为 null 表示新建），根因与修法见 useSettingsScopeForm。
  const { form, openForm, closeForm } = useSettingsScopeForm<{ hook: Hook | null }>(scope);
  const editingHook = form?.hook ?? null;
  const selectedScopeKey = scope.selectedScopeKey;
  const setSelectedScopeKey = scope.setSelectedScopeKey;
  const handleScopeKeyChange = setSelectedScopeKey;
  const workspaceTabs = scope.deviceTargets;
  const deferredQuery = useDeferredValue(query);
  const selectedWorkspace =
    scope.resolution.status === "ready" && scope.resolution.kind === "workspace"
      ? scope.resolution.target
      : undefined;
  const userScope = scope.user.status === "ready" ? scope.user : null;
  const scopeBlocked = resolveSettingsScopeBlock(scope, !selectedWorkspace);
  const activeScope: HookScope = selectedWorkspace ? "project" : "user";
  const { workspacePath: targetWorkspacePath, workspaceIdentity: targetWorkspaceIdentity } =
    resolveHookScopeTarget(selectedWorkspace, userScope?.target);
  const hooksTarget = {
    workspacePath: targetWorkspacePath,
    workspaceIdentity: targetWorkspaceIdentity,
  };
  const cacheAuthorityKey = selectedWorkspace
    ? "pi-project"
    : (userScope?.cacheAuthorityKey ?? "pi-user");
  const resolvedTargetServices = useWorkspaceServicesResolution(
    targetWorkspacePath,
    selectedWorkspace?.remoteSessionId,
    targetWorkspaceIdentity,
    selectedWorkspace?.remoteTarget,
    {
      unscopedServices: selectedWorkspace ? undefined : userScope?.unscopedServices,
      forceUnscoped: !selectedWorkspace,
    },
  );
  // 设备离线或远端 attachment 未就绪时暂停全部 RPC（fail-closed），不借用其他 Host 的服务。
  const targetServiceResolution = scopeBlocked
    ? { ...resolvedTargetServices, rpcReady: false }
    : resolvedTargetServices;
  // Scope 切到另一个远程 workspace 后，路径已切换但 hooks/plugin 服务仍来自
  // 当前激活 workspace。这里让服务 host 与 target 身份同源，等待连接时不发送越界 RPC。
  const { hooksService: targetHooksService } = targetServiceResolution.services;
  const hooksService = useMemo<IHooksService>(
    () => ({
      loadHooks: (params) => targetHooksService.loadHooks({ ...params, scope: activeScope }),
      saveHooks: (params) => targetHooksService.saveHooks({ ...params, scope: activeScope }),
    }),
    [targetHooksService, activeScope],
  );
  const editableHooks = hooksState.hooks;
  const normalizedQuery = deferredQuery.trim().toLowerCase();
  const filteredEditableHooks = useMemo(
    () => editableHooks.filter((hook) => hookMatchesQuery(hook, normalizedQuery)),
    [editableHooks, normalizedQuery],
  );
  const hooksStateInitialize = hooksState.initialize;
  useEffect(() => {
    if (!targetServiceResolution.rpcReady) return;
    void hooksStateInitialize(
      hooksTarget.workspacePath ?? undefined,
      hooksTarget.workspaceIdentity,
      hooksService,
      cacheAuthorityKey,
    );
  }, [
    hooksService,
    cacheAuthorityKey,
    hooksStateInitialize,
    hooksTarget.workspaceIdentity,
    hooksTarget.workspacePath,
    targetServiceResolution.rpcReady,
  ]);

  const handleRefresh = useCallback(async () => {
    if (!targetServiceResolution.rpcReady) return;
    await hooksStateInitialize(
      hooksTarget.workspacePath ?? undefined,
      hooksTarget.workspaceIdentity,
      hooksService,
      cacheAuthorityKey,
    );
  }, [
    hooksService,
    cacheAuthorityKey,
    hooksStateInitialize,
    hooksTarget.workspaceIdentity,
    hooksTarget.workspacePath,
    targetServiceResolution.rpcReady,
  ]);

  const invalidateDraft = useCallback(
    async (reason: string) => {
      await invalidateDeferredDraftSessionForRuntimeChange({
        logScope: "hooks",
        reason,
        workspaceIdentity: targetWorkspaceIdentity,
        workspacePath: targetWorkspacePath,
      });
    },
    [targetWorkspaceIdentity, targetWorkspacePath],
  );

  const hooksStateAddHook = hooksState.addHook;
  const hooksStateUpdateHook = hooksState.updateHook;
  const handleSaveHook = useCallback(
    async (config: HookConfig) => {
      try {
        if (editingHook) {
          await hooksStateUpdateHook(editingHook.id, config, hooksService);
          await invalidateDraft("hook-updated");
        } else {
          await hooksStateAddHook(config, hooksService);
          await invalidateDraft("hook-added");
        }
        closeForm();
      } catch (error) {
        toast(error instanceof Error ? error.message : String(error));
      }
    },
    [
      closeForm,
      editingHook,
      hooksService,
      hooksStateAddHook,
      hooksStateUpdateHook,
      invalidateDraft,
    ],
  );
  const handleCreateHook = useCallback(() => {
    openForm({ hook: null });
  }, [openForm]);

  const hooksStateDeleteHook = hooksState.deleteHook;
  const handleDelete = useCallback(
    async (hook: Hook) => {
      const confirmed = await confirmDialog({
        confirmVariant: "destructive",
        title: intl.formatMessage({ id: "settings.hooks.delete" }),
        description: intl.formatMessage(
          { id: "settings.hooks.deleteDescription" },
          { event: hook.event },
        ),
        confirmLabel: intl.formatMessage({ id: "common.delete" }),
      });
      if (!confirmed) return;
      try {
        await hooksStateDeleteHook(hook.id, hooksService);
        await invalidateDraft("hook-deleted");
        closeForm();
      } catch (error) {
        toast(error instanceof Error ? error.message : String(error));
      }
    },
    [closeForm, confirmDialog, hooksService, hooksStateDeleteHook, intl, invalidateDraft],
  );

  const hooksStateToggleHook = hooksState.toggleHook;
  const handleToggle = useCallback(
    async (hook: Hook, enabled: boolean) => {
      try {
        await hooksStateToggleHook(hook.id, enabled, hooksService);
        await invalidateDraft(enabled ? "hook-enabled" : "hook-disabled");
      } catch (error) {
        toast(error instanceof Error ? error.message : String(error));
      }
    },
    [hooksService, hooksStateToggleHook, invalidateDraft],
  );

  const { plugins, open, detail } = usePluginSources(
    targetServiceResolution.services,
    activeScope === "project" ? "workspace" : "user",
    targetWorkspacePath,
    targetWorkspaceIdentity,
    targetServiceResolution.rpcReady,
    "hooks",
  );
  const provided = plugins.flatMap((pkg) =>
    pkg.hooks
      .filter((h) => (h.event + " " + pkg.label).toLowerCase().includes(normalizedQuery))
      .map((h) => ({ ...h, pkg })),
  );
  if (detail) return detail;
  if (form && targetServiceResolution.rpcReady) {
    return (
      <>
        <SettingsBreadcrumbReporter
          items={[
            {
              label: editingHook?.event ?? intl.formatMessage({ id: "settings.hooks.add" }),
            },
          ]}
          onSectionSelect={closeForm}
        />
        <SettingsScopeDeviceProvider
          device={scope.device}
          userAvailable={scope.user.status !== "unavailable"}
        >
          <HookForm
            hook={editingHook ?? undefined}
            workspaceAvailable={Boolean(targetWorkspacePath)}
            defaultStorageLevel={activeScope}
            selectedScopeKey={scope.toLocalScopeKey(selectedScopeKey)}
            workspaceTabs={workspaceTabs}
            onScopeKeyChange={(localKey) => handleScopeKeyChange(scope.toPageScopeKey(localKey))}
            onSave={handleSaveHook}
            onDelete={editingHook ? handleDelete : undefined}
            onCancel={closeForm}
            isEditing={Boolean(editingHook)}
          />
        </SettingsScopeDeviceProvider>
      </>
    );
  }

  const loading = hooksState.loading;
  const error = hooksState.error;
  const visibleCount = filteredEditableHooks.length + provided.length;
  const totalCount = editableHooks.length;
  const hasSearchResultEmpty = Boolean(normalizedQuery) && visibleCount === 0;
  return (
    <div className="space-y-6" data-testid="hooks-settings-section">
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <PluginScopeMenu
            align="start"
            groups={scope.groups}
            selectedScopeKey={selectedScopeKey}
            selectedDevice={scope.device}
            onScopeKeyChange={handleScopeKeyChange}
          />
          <div className="hidden h-4 w-px bg-border sm:block" aria-hidden="true" />
          <div
            data-independent-capability-count="true"
            className="flex h-7 items-center gap-1 px-3 text-ui-base font-medium text-foreground"
          >
            <span>{intl.formatMessage({ id: "settings.hooks.title" })}</span>
            <span className="text-ui-sm text-foreground-subtle">{visibleCount}</span>
          </div>
        </div>
        <SettingsSearchInput
          containerClassName="w-full sm:ml-auto sm:w-64"
          clearLabel={intl.formatMessage({ id: "settings.search.clear" })}
          value={query}
          onClear={() => setQuery("")}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={intl.formatMessage({
            id: "settings.hooks.searchPlaceholder",
          })}
        />
      </div>

      {activeScope === "project" && !hooksState.loading && !hooksState.trusted ? (
        <p className="text-ui-base text-foreground-subtle">
          {intl.formatMessage({ id: "settings.hooks.piTrust" })}
        </p>
      ) : null}
      {targetServiceResolution.rpcReady && error ? (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-ui-base text-destructive">
          {error}
        </div>
      ) : null}

      {scopeBlocked ? (
        <SettingsScopeBlockedNotice state={scopeBlocked} device={scope.device} />
      ) : !targetServiceResolution.rpcReady ? (
        <PluginLoadingState label={intl.formatMessage({ id: "common.connecting" })} />
      ) : loading && totalCount === 0 ? (
        <PluginLoadingState label={intl.formatMessage({ id: "common.loading" })} />
      ) : hasSearchResultEmpty ? (
        <PluginSearchEmptyState label={intl.formatMessage({ id: "settings.hooks.searchEmpty" })} />
      ) : (
        <HooksList
          provided={provided}
          open={open}
          editableHooks={filteredEditableHooks}
          operatingHookId={hooksState.operatingHookId}
          installedEmptyTitle={intl.formatMessage({
            id: "settings.plugin.hooks.emptyInstalledTitle",
          })}
          installedEmptyDescription={intl.formatMessage({
            id: "settings.plugin.hooks.emptyInstalledDescription",
          })}
          installedEmptyActions={
            <Button type="button" variant="default" size="lg" onClick={handleCreateHook}>
              <Plus data-icon="inline-start" aria-hidden="true" />
              {intl.formatMessage({ id: "settings.hooks.add" })}
            </Button>
          }
          installedAction={
            <SettingsResourceHeaderActions
              onRefresh={() => void handleRefresh()}
              onNew={handleCreateHook}
              newActionId="settings.hooks.add"
            />
          }
          onEdit={(target) => openForm({ hook: target })}
          onToggle={handleToggle}
        />
      )}
    </div>
  );
}

function hookMatchesQuery(hook: Hook, normalizedQuery: string): boolean {
  if (!normalizedQuery) {
    return true;
  }
  return [
    hook.event,
    hook.type,
    hook.matcher,
    hook.command,
    ...(hook.args ?? []),
    hook.location?.directoryPath,
  ].some((value) => value?.toLowerCase().includes(normalizedQuery));
}
