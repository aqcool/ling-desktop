import { modeTriggerColor } from "@/chat-input-toolbar/display-help.js";
import { memo, useCallback, useMemo } from "react";
import { BotIcon, LightbulbIcon, XIcon, ChevronDownIcon } from "lucide-react";
import {
  ZCODE_AGENT_PROVIDER,
  getZCodeAgentAvailableModes,
  type ZCodeConfigOption,
} from "@zcode/shared";
import {
  TID_CHAT_MODE_SELECT_TRIGGER,
  TID_CHAT_MODE_SELECT_ITEM,
  TID_V4_COMPOSER_INPUT,
  testId,
} from "@zcode/shared/test-ids";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu.js";
import { RollingToolbarLabel } from "@/chat-input-toolbar/RollingToolbarLabel.js";
import { Button } from "@/components/ui/button.js";
import { cn } from "@/components/lib/utils.js";
import {
  getModeOptionDisplayLabel,
  getModeOptionDescriptionMessageId,
  resolveModeOptionIcon,
} from "@/chat-input-toolbar/display.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { useYoloModeConfirmation } from "@/hooks/useConfirmDialog.js";
import { useConfirmDialogStore } from "@/store/confirmDialogStore.js";
import { isCoarseTouchDevice } from "@/lib/pickerFocus.js";
import { useShortcutCommandLabel } from "@/shortcuts/useShortcutBindings.js";
import { ControlHintTooltip } from "@/ControlHintTooltip.js";
import {
  getNextConfigSelectValue,
  useToolbarShortcutBindings,
} from "@/v4/composer/toolbarShortcuts.js";
import type { V4ComposerToolbarProps } from "@/v4/composer/V4ComposerToolbar.js";

function noop(): void {}

/** Pi 模式只编辑草稿的 planEnabled，权限档位独立保留。 */
function V4ComposerModeSwitchImpl({
  provider,
  localPiModes,
  draftConfig,
  disabled,
  activeConfigPicker,
  onConfigPickerOpenChange,
  onSwitchMode,
}: Pick<
  V4ComposerToolbarProps,
  | "workspacePath"
  | "workspaceIdentity"
  | "provider"
  | "draftConfig"
  | "disabled"
  | "activeConfigPicker"
  | "onConfigPickerOpenChange"
  | "onSwitchMode"
> & { localPiModes: boolean }) {
  const { intl } = useZCodeIntl();
  // 原草稿回调随 scope 换代，旧确认不能把权限写入后来选中的任务。
  const confirmMode = useYoloModeConfirmation(disabled ? null : onSwitchMode, draftConfig?.mode);
  const requestSwitchMode = useCallback(
    (mode: string) => {
      confirmMode(mode, () => onSwitchMode(mode));
    },
    [confirmMode, onSwitchMode],
  );
  const displayProvider = provider ?? ZCODE_AGENT_PROVIDER;
  const modeShortcutLabel = useShortcutCommandLabel("cycleSessionMode");
  const modes = getZCodeAgentAvailableModes();
  const permissions = modes.filter((mode) => mode.id !== "plan");
  // 新菜单隐藏 Edit，但历史草稿仍可回显，不能因候选变化隐藏整个权限入口。
  const selected =
    permissions.find((mode) => mode.id === draftConfig?.mode) ??
    (draftConfig?.mode === "edit" ? { id: "edit", name: "Edit" } : undefined);
  const label = (mode: (typeof modes)[number]) =>
    getModeOptionDisplayLabel(intl, displayProvider, { value: mode.id, name: mode.name });
  const plan = modes.find((mode) => mode.id === "plan")!;
  const planLabel = label(plan);
  // Plan 拆成独立勾选项后仍需保留原菜单说明，复用相同的国际化映射。
  const planDescriptionId = getModeOptionDescriptionMessageId(displayProvider, { value: plan.id });
  const modeOption = useMemo<ZCodeConfigOption>(
    () => ({
      id: "mode",
      name: "Mode",
      category: "mode",
      type: "select",
      currentValue: draftConfig?.mode ?? "build",
      options: getZCodeAgentAvailableModes()
        .filter((mode) => mode.id !== "plan")
        .map((mode) => ({ value: mode.id, name: mode.name })),
    }),
    [draftConfig?.mode],
  );
  const piMode = draftConfig?.planEnabled ? "plan" : "agent";
  const selectPiMode = useCallback(
    (next: string) => {
      if (next !== piMode) onSwitchMode(next === "plan" ? "plan" : "plan-off");
    },
    [onSwitchMode, piMode],
  );
  const cycle = useCallback(() => {
    if (localPiModes) return selectPiMode(piMode === "plan" ? "agent" : "plan");
    const next = getNextConfigSelectValue(modeOption);
    if (next) requestSwitchMode(next);
  }, [localPiModes, modeOption, piMode, requestSwitchMode, selectPiMode]);
  useToolbarShortcutBindings({
    hasAnyOption: localPiModes || Boolean(selected),
    toolbarDisabled: disabled,
    modelMenuDisabled: true,
    modeOption,
    onCycleSessionMode: cycle,
    onOpenModelMenu: noop,
    onCycleThoughtLevel: noop,
  });
  if (!selected && !localPiModes) return null;
  const Icon = localPiModes
    ? piMode === "plan"
      ? LightbulbIcon
      : BotIcon
    : resolveModeOptionIcon(selected?.id);
  const triggerLabel = localPiModes ? (piMode === "plan" ? "Plan" : "Agent") : label(selected!);
  const switchLabel = intl.formatMessage({ id: "chat.toolbar.mode.label" });
  return (
    <div className="flex min-w-0 items-center gap-1">
      <DropdownMenu
        open={activeConfigPicker === "mode"}
        onOpenChange={(open) => onConfigPickerOpenChange("mode", open)}
      >
        <ControlHintTooltip
          title={switchLabel}
          shortcut={modeShortcutLabel}
          open={activeConfigPicker === "mode" ? false : undefined}
        >
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              disabled={disabled}
              data-testid={TID_CHAT_MODE_SELECT_TRIGGER}
              data-composer-collapse-priority="1"
              aria-label={localPiModes ? `${switchLabel} · ${triggerLabel}` : switchLabel}
              data-pi-mode={localPiModes ? piMode : undefined}
              className={cn(
                "group/mode h-7 gap-1 rounded-lg px-2 text-ui-base data-[composer-compact=true]:w-7 data-[composer-compact=true]:px-0",
                !localPiModes && modeTriggerColor(selected!.id),
              )}
            >
              <Icon className="size-4" />
              <span className="inline group-data-[composer-compact=true]/mode:hidden">
                {/* Plan 菜单重写时普通 span 丢失了旧 ConfigSelect 的翻滚；复用同一动画组件恢复。 */}
                <RollingToolbarLabel label={triggerLabel} />
              </span>
              <ChevronDownIcon className="size-3.5 group-data-[composer-compact=true]/mode:hidden" />
            </Button>
          </DropdownMenuTrigger>
        </ControlHintTooltip>
        <DropdownMenuContent
          side="top"
          sideOffset={4}
          className="w-64"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (!useConfirmDialogStore.getState().pendingRequest && !isCoarseTouchDevice())
              document
                .querySelector<HTMLElement>(`[data-testid="${TID_V4_COMPOSER_INPUT}"]`)
                ?.focus();
          }}
        >
          {/* 旧权限档位不参与 Pi 工具审批，混在同一菜单会让用户误以为设置生效。 */}
          {localPiModes ? (
            <DropdownMenuRadioGroup value={piMode} onValueChange={selectPiMode}>
              {(["agent", "plan"] as const).map((id) => {
                const ModeIcon = id === "agent" ? BotIcon : LightbulbIcon;
                return (
                  <DropdownMenuRadioItem
                    key={id}
                    value={id}
                    data-testid={testId(TID_CHAT_MODE_SELECT_ITEM, id)}
                    className="min-h-13 items-start gap-3 py-2"
                  >
                    <ModeIcon className="mt-0.5 size-4.5 shrink-0" />
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span>{id === "agent" ? "Agent" : "Plan"}</span>
                      <span className="text-ui-sm text-foreground-subtle">
                        {intl.formatMessage({
                          id:
                            id === "agent" ? "chat.pi.agentDescription" : "chat.pi.planDescription",
                        })}
                      </span>
                    </span>
                  </DropdownMenuRadioItem>
                );
              })}
            </DropdownMenuRadioGroup>
          ) : (
            <>
              <DropdownMenuCheckboxItem
                checked={draftConfig?.planEnabled ?? false}
                onCheckedChange={(checked) => onSwitchMode(checked ? "plan" : "plan-off")}
                data-testid={testId(TID_CHAT_MODE_SELECT_ITEM, "plan")}
                className="min-h-13 items-start gap-3 py-2"
              >
                <LightbulbIcon className="mt-0.5 size-4.5 shrink-0" />
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span>{planLabel}</span>
                  {planDescriptionId && (
                    <span className="text-ui-sm text-foreground-subtle">
                      {intl.formatMessage({ id: planDescriptionId })}
                    </span>
                  )}
                </span>
              </DropdownMenuCheckboxItem>
              <DropdownMenuSeparator />
              <DropdownMenuRadioGroup value={selected?.id} onValueChange={requestSwitchMode}>
                {permissions.map((mode) => {
                  const ModeIcon = resolveModeOptionIcon(mode.id);
                  const descriptionId = getModeOptionDescriptionMessageId(displayProvider, {
                    value: mode.id,
                  });
                  return (
                    <DropdownMenuRadioItem
                      key={mode.id}
                      value={mode.id}
                      data-testid={testId(TID_CHAT_MODE_SELECT_ITEM, mode.id)}
                      className="min-h-13 items-start gap-3 py-2"
                    >
                      <ModeIcon className="mt-0.5 size-4.5 shrink-0" />
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span>{label(mode)}</span>
                        {descriptionId && (
                          <span className="text-ui-sm text-foreground-subtle">
                            {intl.formatMessage({ id: descriptionId })}
                          </span>
                        )}
                      </span>
                    </DropdownMenuRadioItem>
                  );
                })}
              </DropdownMenuRadioGroup>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {draftConfig?.planEnabled && (
        <span data-testid="v4-composer-plan-marker" className="flex items-center gap-1">
          <span
            role="separator"
            aria-orientation="vertical"
            className="h-3 w-px shrink-0 bg-border"
          />
          <ControlHintTooltip title={intl.formatMessage({ id: "chat.plan.removeMarker" })}>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              data-composer-collapse-priority="2"
              onClick={() => onSwitchMode("plan-off")}
              aria-label={intl.formatMessage({ id: "chat.plan.removeMarker" })}
              className={
                localPiModes
                  ? "size-7 rounded-lg p-0 text-foreground-subtle"
                  : "group/plan h-7 gap-1 rounded-lg px-2 text-ui-base text-foreground-subtle hover:text-foreground-subtle data-[composer-compact=true]:w-7 data-[composer-compact=true]:px-0"
              }
            >
              {localPiModes ? (
                <XIcon className="size-4" />
              ) : (
                <>
                  <LightbulbIcon className="size-4 group-hover/plan:hidden group-focus-visible/plan:hidden" />
                  <XIcon className="hidden size-4 group-hover/plan:block group-focus-visible/plan:block" />
                  <span className="inline group-data-[composer-compact=true]/plan:hidden">
                    {intl.formatMessage({ id: "mode.plan" })}
                  </span>
                </>
              )}
            </Button>
          </ControlHintTooltip>
        </span>
      )}
    </div>
  );
}
export const V4ComposerModeSwitch = memo(V4ComposerModeSwitchImpl);
