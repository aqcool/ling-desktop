import { modeTriggerColor } from "@/chat-input-toolbar/display-help.js";
import { memo, useCallback, useMemo, useRef, useState } from "react";
import { useBuiltinPlugins } from "@/extension-slots/builtins/registry.js";
import { useSettings } from "@/hooks/useSettingService.js";
import { useBaseWorkspaceServices } from "@/hooks/useWorkspaceServices.js";
import { Box, BotIcon, LightbulbIcon } from "lucide-react";
import {
  LING_AGENT_PROVIDER,
  getLingAgentAvailableModes,
  type LingConfigOption,
} from "@ling/shared";
import {
  TID_CHAT_MODE_SELECT_TRIGGER,
  TID_CHAT_MODE_SELECT_ITEM,
  TID_V4_COMPOSER_INPUT,
  TID_V4_COMPOSER,
  testId,
} from "@ling/shared/test-ids";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "@/components/ui/dropdown-menu.js";
import { RollingToolbarLabel } from "@/chat-input-toolbar/RollingToolbarLabel.js";
import { Button } from "@/components/ui/button.js";
import { cn } from "@/components/lib/utils.js";
import {
  getModeOptionDisplayLabel,
  getModeOptionDescriptionMessageId,
  resolveModeOptionIcon,
} from "@/chat-input-toolbar/display.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import { useYoloModeConfirmation } from "@/hooks/useConfirmDialog.js";
import { useConfirmDialogStore } from "@/store/confirmDialogStore.js";
import { isCoarseTouchDevice } from "@/lib/pickerFocus.js";
import { useShortcutCommandLabel } from "@/shortcuts/useShortcutBindings.js";
import { ControlHintTooltip } from "@/ControlHintTooltip.js";
import {
  getNextConfigSelectValue,
  useToolbarShortcutBindings,
} from "@/composer/toolbarShortcuts.js";
import type { ComposerToolbarProps } from "@/composer/ComposerToolbar.js";

function noop(): void {}

/** Pi 模式只编辑草稿的 planEnabled，权限档位独立保留。 */
function ComposerModeSwitchImpl({
  provider,
  localPiModes,
  draftConfig,
  disabled,
  activeConfigPicker,
  onConfigPickerOpenChange,
  onSwitchMode,
}: Pick<
  ComposerToolbarProps,
  | "workspacePath"
  | "workspaceIdentity"
  | "provider"
  | "draftConfig"
  | "disabled"
  | "activeConfigPicker"
  | "onConfigPickerOpenChange"
  | "onSwitchMode"
> & { localPiModes: boolean }) {
  const { intl } = useLingIntl();
  const plugins = useBuiltinPlugins();
  const showPermissions =
    !localPiModes || !!plugins?.some((p) => p.pluginId === "builtin-pi-permissions" && p.enabled);
  const controls = useRef<HTMLDivElement>(null);
  // 菜单开关时在 false 和 undefined 间切换会改变 Radix 的受控模式。两按钮共用一个提示状态。
  const [activeHint, setActiveHint] = useState<"mode" | "permissions" | null>(null);
  // 两个对话并排时，菜单只能把焦点还给所在的输入框。
  function restoreFocus(event: Event) {
    event.preventDefault();
    // 上一个菜单淡出期间可能已打开另一个菜单，不能把它的焦点抢走。
    if (
      !useConfirmDialogStore.getState().pendingRequest &&
      !isCoarseTouchDevice() &&
      !controls.current?.querySelector('[aria-expanded="true"]')
    ) {
      controls.current
        ?.closest(`[data-testid="${TID_V4_COMPOSER}"]`)
        ?.querySelector<HTMLElement>(`[data-testid="${TID_V4_COMPOSER_INPUT}"]`)
        ?.focus();
    }
  }
  const confirmMode = useYoloModeConfirmation(
    disabled || !showPermissions ? null : onSwitchMode,
    draftConfig?.mode,
  );
  const requestSwitchMode = useCallback(
    (mode: string) => {
      if (showPermissions && !disabled) confirmMode(mode, () => onSwitchMode(mode));
    },
    [showPermissions, disabled, confirmMode, onSwitchMode],
  );
  const modeShortcutLabel = useShortcutCommandLabel("cycleSessionMode");
  const piMode = draftConfig?.planEnabled ? "plan" : "agent";
  const selectPiMode = useCallback(
    (next: string) => {
      if (next !== piMode) onSwitchMode(next === "plan" ? "plan" : "plan-off");
    },
    [onSwitchMode, piMode],
  );
  const modeOption = useMemo<LingConfigOption>(
    () => ({
      id: "mode",
      name: "Mode",
      category: "mode",
      type: "select",
      currentValue: piMode,
      options: [
        { value: "agent", name: "Agent" },
        { value: "plan", name: "Plan" },
      ],
    }),
    [piMode],
  );
  const cycle = useCallback(() => {
    const next = getNextConfigSelectValue(modeOption);
    if (next) selectPiMode(next);
  }, [modeOption, selectPiMode]);
  useToolbarShortcutBindings({
    hasAnyOption: true,
    toolbarDisabled: disabled,
    modelMenuDisabled: true,
    modeOption,
    onCycleSessionMode: cycle,
    onOpenModelMenu: noop,
    onCycleThoughtLevel: noop,
  });
  const modeOptions = [
    {
      id: "agent",
      Icon: BotIcon,
      label: "Agent",
      description: intl.formatMessage({ id: "chat.pi.agentDescription" }),
    },
    {
      id: "plan",
      Icon: LightbulbIcon,
      label: "Plan",
      description: intl.formatMessage({ id: "chat.pi.planDescription" }),
    },
  ] as const;
  const displayProvider = provider ?? LING_AGENT_PROVIDER;
  const permissionOptions = getLingAgentAvailableModes()
    .filter((m) => m.id !== "plan")
    .map(({ id, name }) => {
      const descriptionId = localPiModes
        ? "chat.pi.permission." + id + ".description"
        : getModeOptionDescriptionMessageId(displayProvider, { value: id });
      return {
        id,
        Icon: resolveModeOptionIcon(id),
        label: localPiModes
          ? intl.formatMessage({ id: "chat.pi.permission." + id })
          : getModeOptionDisplayLabel(intl, displayProvider, { value: id, name }),
        description: descriptionId ? intl.formatMessage({ id: descriptionId }) : "",
      };
    });
  const permission =
    permissionOptions.find((option) => option.id === draftConfig?.mode) ??
    permissionOptions.find((option) => option.id === "build")!;
  function renderPicker(
    kind: "mode" | "permissions",
    items: Readonly<typeof permissionOptions>,
    selected: typeof permission,
    onSelect: (id: string) => void,
  ) {
    const mode = kind === "mode";
    const open = activeConfigPicker === kind;
    const hint = intl.formatMessage({
      id: mode ? "chat.toolbar.mode.label" : "settings.piPermissions.title",
    });
    const Icon = selected.Icon;
    return (
      <DropdownMenu
        open={open}
        onOpenChange={(value) => {
          if (value) setActiveHint(null);
          onConfigPickerOpenChange(kind, value);
        }}
      >
        <ControlHintTooltip
          title={hint + " · " + selected.label}
          shortcut={mode ? modeShortcutLabel : undefined}
          open={!activeConfigPicker && activeHint === kind}
          onOpenChange={(visible) => {
            if (visible && !activeConfigPicker) setActiveHint(kind);
            if (!visible) setActiveHint((current) => (current === kind ? null : current));
          }}
        >
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              disabled={disabled || (!mode && !draftConfig?.mode)}
              data-testid={mode ? TID_CHAT_MODE_SELECT_TRIGGER : "pi-permissions-trigger"}
              data-composer-collapse-priority={mode ? "2" : "1"}
              aria-label={hint + " · " + selected.label}
              data-pi-mode={mode ? piMode : undefined}
              data-mode={mode ? undefined : selected.id}
              className={cn(
                "group/mode h-7 gap-1 rounded-lg px-2 text-ui-base data-[composer-compact=true]:w-7 data-[composer-compact=true]:px-0",
                !mode && selected.id !== "guarded" && modeTriggerColor(selected.id),
              )}
            >
              <Icon className="size-4" />
              <span className="inline group-data-[composer-compact=true]/mode:hidden">
                <RollingToolbarLabel label={selected.label} />
              </span>
            </Button>
          </DropdownMenuTrigger>
        </ControlHintTooltip>
        <DropdownMenuContent
          side="top"
          sideOffset={4}
          className="w-64"
          onCloseAutoFocus={restoreFocus}
        >
          <DropdownMenuRadioGroup value={selected.id} onValueChange={onSelect}>
            {items.map(({ id, Icon: OptionIcon, label, description }) => (
              <DropdownMenuRadioItem
                key={id}
                value={id}
                data-testid={testId(TID_CHAT_MODE_SELECT_ITEM, id)}
                data-mode-option={mode ? id : undefined}
                data-permission-option={mode ? undefined : id}
                className="min-h-13 gap-3 py-2"
              >
                <OptionIcon className="size-4.5 shrink-0" />
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span>{label}</span>
                  <span className="text-ui-sm text-foreground-subtle">{description}</span>
                </span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }
  return (
    <div ref={controls} className="flex min-w-0 items-center gap-1">
      {localPiModes && plugins?.some((p) => p.pluginId === "builtin-pi-sandbox" && p.enabled) && (
        <SandboxIndicator />
      )}
      {renderPicker("mode", modeOptions, modeOptions[piMode === "plan" ? 1 : 0], selectPiMode)}
      {piMode === "agent" &&
        showPermissions &&
        renderPicker("permissions", permissionOptions, permission, requestSwitchMode)}
    </div>
  );
}
export const ComposerModeSwitch = memo(ComposerModeSwitchImpl);

function SandboxIndicator() {
  const { settings } = useSettings({ services: useBaseWorkspaceServices() });
  const { intl } = useLingIntl();
  if (!settings?.piSandbox?.enabled) return null;
  const title = intl.formatMessage({ id: "settings.piSandbox.indicator" });
  return (
    <ControlHintTooltip title={title}>
      <span
        role="img"
        aria-label={title}
        data-testid="pi-sandbox-indicator"
        className="inline-flex shrink-0 items-center px-1 text-foreground-subtle"
      >
        <Box className="size-4" />
      </span>
    </ControlHintTooltip>
  );
}
