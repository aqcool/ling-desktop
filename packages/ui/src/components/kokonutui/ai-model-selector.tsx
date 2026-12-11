"use client";

/**
 * @author: @kokonutui
 * @description: AI Model Selector
 * @version: 1.0.0
 * @date: 2026-10-15
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "motion/react";
import { Popover, Portal } from "radix-ui";
import * as RovingFocusGroup from "@radix-ui/react-roving-focus";
import { CheckIcon, ChevronDownIcon, SettingsIcon, XIcon, ZapIcon, BoxIcon } from "lucide-react";
import {
  TID_CHAT_MODEL_GUIDE,
  TID_CHAT_MODEL_GUIDE_DISMISS,
  TID_CHAT_MODEL_SELECT_GROUP,
  TID_CHAT_MODEL_SELECT_ITEM,
  TID_CHAT_MODEL_SELECT_TRIGGER,
  testId,
} from "@zcode/shared/test-ids";
import { ControlHintTooltip } from "@/ControlHintTooltip.js";
import { Button } from "@/components/ui/button.js";
import { ScrollFadeViewport } from "@/components/ui/scroll-fade-viewport.js";
import { ModelInputCapabilityBadge } from "@/components/ModelInputCapabilityBadge.js";
import { ProviderLogo } from "@/settings/model-provider-section/ProviderLogo.js";
import { LoadingIcon } from "@/components/ui/spinner.js";
import { isNoThoughtLevel, thoughtLevelLabelId } from "@/chat-input-toolbar/thoughtLevelOptions.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { cn } from "@/components/lib/utils.js";
import type { ComposerPlanGroup } from "@/lib/composerPlanGroups.js";
import type { ModelSelectGroupItem } from "@/lib/modelSelectionGroups.js";
import {
  isCoarseTouchDevice,
  shouldRestoreChatInputFocusAfterPickerClose,
} from "@/lib/pickerFocus.js";
import { EffortGlyph, EffortTrack } from "./ai-model-effort.js";

export interface ModelGuide {
  message: string;
  dismissLabel: string;
  onShown: () => void;
  onDismiss: () => void;
}

export interface ModelAction {
  key: string;
  label: string;
  selected: boolean;
  onSelect: () => void;
}

export interface AIModelSelectorProps {
  groups: readonly ComposerPlanGroup[];
  value: string;
  label: string;
  onChange: (value: string) => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  disabled?: boolean;
  pending?: boolean;
  accessibleLabel?: string;
  className?: string;
  shortcut?: string;
  guide?: ModelGuide | null;
  side?: "top" | "bottom";
  align?: "start" | "end";
  closeOnSelect?: boolean;
  focusSelectorOnClose?: string;
  actions?: readonly ModelAction[];
  onManageModels?: () => void;
  provider?: {
    selectedKey?: string;
    error?: string | null;
    onSelect: (group: ComposerPlanGroup, modelValue?: string) => void;
  };
  effort?: {
    levels: readonly { value: string; label: string }[];
    value: string;
    shortcut?: string;
    onChange: (value: string) => void;
  };
  fast?: {
    enabled: boolean;
    label: string;
    description?: string;
    onChange: (enabled: boolean) => void;
  };
}

const EASE_OUT = [0.23, 1, 0.32, 1] as const;

const CLAUDE_MARK = (
  <svg aria-hidden="true" fill="#D97757" viewBox="0 0 256 257">
    <path d="m50.228 170.321 50.357-28.257.843-2.463-.843-1.361h-2.462l-8.426-.518-28.775-.778-24.952-1.037-24.175-1.296-6.092-1.297L0 125.796l.583-3.759 5.12-3.434 7.324.648 16.202 1.101 24.304 1.685 17.629 1.037 26.118 2.722h4.148l.583-1.685-1.426-1.037-1.101-1.037-25.147-17.045-27.22-18.017-14.258-10.37-7.713-5.25-3.888-4.925-1.685-10.758 7-7.713 9.397.649 2.398.648 9.527 7.323 20.35 15.75L94.817 91.9l3.889 3.24 1.555-1.102.195-.777-1.75-2.917-14.453-26.118-15.425-26.572-6.87-11.018-1.814-6.61c-.648-2.723-1.102-4.991-1.102-7.778l7.972-10.823L71.42 0 82.05 1.426l4.472 3.888 6.61 15.101 10.694 23.786 16.591 32.34 4.861 9.592 2.592 8.879.973 2.722h1.685v-1.556l1.36-18.211 2.528-22.36 2.463-28.776.843-8.1 4.018-9.722 7.971-5.25 6.222 2.981 5.12 7.324-.713 4.73-3.046 19.768-5.962 30.98-3.889 20.739h2.268l2.593-2.593 10.499-13.934 17.628-22.036 7.778-8.749 9.073-9.657 5.833-4.601h11.018l8.1 12.055-3.628 12.443-11.342 14.388-9.398 12.184-13.48 18.147-8.426 14.518.778 1.166 2.01-.194 30.46-6.481 16.462-2.982 19.637-3.37 8.88 4.148.971 4.213-3.5 8.62-20.998 5.184-24.628 4.926-36.682 8.685-.454.324.519.648 16.526 1.555 7.065.389h17.304l32.21 2.398 8.426 5.574 5.055 6.805-.843 5.184-12.962 6.611-17.498-4.148-40.83-9.721-14-3.5h-1.944v1.167l11.666 11.406 21.387 19.314 26.767 24.887 1.36 6.157-3.434 4.86-3.63-.518-23.526-17.693-9.073-7.972-20.545-17.304h-1.36v1.814l4.73 6.935 25.017 37.59 1.296 11.536-1.814 3.76-6.481 2.268-7.13-1.297-14.647-20.544-15.1-23.138-12.185-20.739-1.49.843-7.194 77.448-3.37 3.953-7.778 2.981-6.48-4.925-3.436-7.972 3.435-15.749 4.148-20.544 3.37-16.333 3.046-20.285 1.815-6.74-.13-.454-1.49.194-15.295 20.999-23.267 31.433-18.406 19.702-4.407 1.75-7.648-3.954.713-7.064 4.277-6.286 25.47-32.405 15.36-20.092 9.917-11.6-.065-1.686h-.583L44.07 198.125l-12.055 1.555-5.185-4.86.648-7.972 2.463-2.593 20.35-13.999-.064.065Z" />
  </svg>
);

/** The model's mark: its own icon, the Claude mark, or its first letter. */
function ModelMark({ name, icon }: { name: string; icon?: ReactNode }) {
  if (icon) {
    return <>{icon}</>;
  }
  if (/^claude\b/i.test(name)) {
    return CLAUDE_MARK;
  }
  return (
    <span className="flex size-full items-center justify-center rounded-full bg-foreground font-semibold text-ui-xs text-background">
      {Array.from(name)[0]?.toUpperCase()}
    </span>
  );
}

function ModelChoice({
  item,
  group,
  selected,
  disabled,
  description,
  onChoose,
}: {
  item: ModelSelectGroupItem;
  group: ComposerPlanGroup;
  selected: boolean;
  disabled: boolean;
  description: string;
  onChoose: () => void;
}) {
  const locked = !!item.lockedReason;
  const reduce = useReducedMotion();
  return (
    <RovingFocusGroup.Item asChild active={selected} focusable={!disabled && !locked}>
      <button
        type="button"
        role="option"
        data-testid={testId(TID_CHAT_MODEL_SELECT_ITEM, item.value)}
        data-model-option-locked={locked || undefined}
        data-model-option-selected={selected || undefined}
        data-checked={selected || undefined}
        disabled={disabled}
        aria-label={item.name}
        aria-selected={selected}
        aria-disabled={locked || disabled}
        className={cn(
          "flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-ui-base outline-hidden transition-colors duration-150 hover:bg-foreground/5 focus-visible:bg-foreground/5 disabled:pointer-events-none",
          locked && "cursor-not-allowed text-foreground-subtlest",
        )}
        onKeyDown={(event) => {
          if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
          if (event.altKey || event.metaKey || event.ctrlKey || event.nativeEvent.isComposing)
            return;
          // Radix 默认只移动焦点，且在下一次事件循环执行。这里让选中值和焦点随同一次按键更新。
          event.preventDefault();
          const list = event.currentTarget.closest('[role="listbox"]');
          if (!list || locked || disabled) return;
          const rows = Array.from(
            list.querySelectorAll<HTMLButtonElement>(
              '[role="option"]:not([aria-disabled="true"]):not(:disabled)',
            ),
          );
          const current = rows.indexOf(event.currentTarget);
          if (current < 0 || rows.length < 2) return;
          const next =
            rows[(current + (event.key === "ArrowUp" ? -1 : 1) + rows.length) % rows.length]!;
          next.focus();
          if (next.getAttribute("aria-selected") !== "true") next.click();
        }}
        onClick={() => {
          if (!locked && !disabled) onChoose();
        }}
      >
        <span
          aria-hidden="true"
          className="flex size-4 shrink-0 items-center justify-center self-start pt-1 [&>*]:size-3.5"
        >
          <ModelMark
            name={item.name}
            icon={group.logo && <ProviderLogo logo={group.logo} className="size-3.5" />}
          />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="min-w-0 truncate" title={item.name}>
              {item.name}
            </span>
            {item.badgeLabel && (
              <span className="shrink-0 rounded-full bg-surface px-1 py-px text-ui-xs font-medium text-foreground-subtle">
                {item.badgeLabel}
              </span>
            )}
            {item.supportsVisionInput && <ModelInputCapabilityBadge />}
          </span>
          {description && (
            <span
              data-model-description=""
              title={description}
              className="block truncate text-ui-sm leading-4 text-foreground-subtle"
            >
              {description}
            </span>
          )}
        </span>
        <span className="ml-auto flex size-4 shrink-0 items-center justify-center">
          {selected && (
            <svg
              data-model-check=""
              aria-hidden="true"
              className="size-4 text-foreground"
              fill="none"
              viewBox="0 0 16 16"
            >
              <motion.path
                animate={{ pathLength: 1 }}
                d="M3.5 8.5 6.5 11.5 12.5 4.5"
                initial={{ pathLength: 0 }}
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.75}
                transition={{ duration: reduce ? 0 : 0.22, ease: EASE_OUT }}
              />
            </svg>
          )}
        </span>
      </button>
    </RovingFocusGroup.Item>
  );
}

function effortHintKey(value: string) {
  const key = thoughtLevelLabelId(value)?.split(".").pop();
  if (key === "minimal") return "low";
  if (key === "ultra") return "max";
  if (key === "xhigh") return "high";
  return key ?? "custom";
}

function AIModelSelector(props: AIModelSelectorProps) {
  const { intl, locale } = useZCodeIntl();
  const format = useMemo(() => new Intl.NumberFormat(locale), [locale]);
  const [internalOpen, setInternalOpen] = useState(false);
  const open = props.open ?? internalOpen;
  const {
    pending = false,
    disabled = false,
    guide,
    onManageModels,
    focusSelectorOnClose,
    closeOnSelect,
  } = props;
  const reduce = useReducedMotion();
  const trigger = useRef<HTMLButtonElement>(null);
  // 连接目录和选中值分开返回。等待确认时只保留上次完整展示，事件始终交给当前调用方。
  const confirmed = useRef(props);
  useLayoutEffect(() => {
    if (!pending) confirmed.current = props;
  }, [pending, props]);
  const { groups, value, label, provider, effort, fast, accessibleLabel } = pending
    ? confirmed.current
    : props;
  const selectedGroup =
    groups.find((g) => g.key === provider?.selectedKey) ??
    groups.find((g) => g.items.some((item) => item.value === value));
  const selected = selectedGroup?.items.find((item) => item.value === value);
  const showGroups = groups.length > 1 || groups.some((group) => !group.items.length);
  const error = props.provider?.error;
  const levels = selected && effort ? effort.levels : [];
  const levelIndex = levels.findIndex((level) => level.value === effort?.value);
  const level = levels[levelIndex];
  const thinking = levels.filter((entry) => !isNoThoughtLevel(entry));
  const step = thinking.findIndex((entry) => entry.value === level?.value) + 1;
  const effortLabel = intl.formatMessage({ id: "chat.toolbar.combined.effort" });
  const pickerLabel = intl.formatMessage({ id: "chat.toolbar.combined.selectModel" });
  const manageLabel = intl.formatMessage({ id: "chat.toolbar.model.manageModels" });
  const guideOpen = !!guide && !open;
  const blocked = disabled || pending;
  const changeOpen = (next: boolean) => {
    if (props.open === undefined) setInternalOpen(next);
    props.onOpenChange?.(next);
  };

  const guideRef = useRef(guide);
  useLayoutEffect(() => {
    guideRef.current = guide;
  }, [guide]);
  useEffect(() => {
    if (open) guideRef.current?.onDismiss();
    if (!guideOpen) return;
    guideRef.current?.onShown();
    const dismiss = (event: PointerEvent) => {
      if (
        !(event.target instanceof Element) ||
        trigger.current?.contains(event.target) ||
        event.target.closest("[data-model-guide]")
      )
        return;
      guideRef.current?.onDismiss();
    };
    document.addEventListener("pointerdown", dismiss, true);
    return () => document.removeEventListener("pointerdown", dismiss, true);
  }, [open, guideOpen]);

  const actions = (
    <>
      {fast && selected && (
        <ControlHintTooltip title={fast.label} description={fast.description} align="start">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-pressed={fast.enabled}
            disabled={blocked}
            aria-label="Fast"
            data-testid="composer-fast-toggle"
            className="size-6 rounded-full p-0 text-foreground-subtle aria-pressed:text-foreground"
            onClick={() => props.fast?.onChange(!fast.enabled)}
          >
            <ZapIcon
              aria-hidden="true"
              className={cn("size-3.5", fast.enabled && "fill-current")}
            />
          </Button>
        </ControlHintTooltip>
      )}
      {onManageModels && (
        <ControlHintTooltip title={manageLabel} align="end">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={manageLabel}
            className="size-6 rounded-full p-0 text-foreground-subtle"
            data-model-footer-action="manage-models"
            disabled={pending}
            onClick={() => {
              changeOpen(false);
              onManageModels();
            }}
          >
            <SettingsIcon aria-hidden="true" className="size-4" />
          </Button>
        </ControlHintTooltip>
      )}
    </>
  );

  const button = (
    <Popover.Trigger asChild>
      <button
        type="button"
        ref={trigger}
        disabled={blocked}
        data-ai-model-selector="trigger"
        data-chat-toolbar-popover-trigger="true"
        data-testid={TID_CHAT_MODEL_SELECT_TRIGGER}
        data-model-current-value={value}
        data-composer-combined-model={provider ? "true" : undefined}
        data-composer-collapse-priority={provider ? "3" : undefined}
        aria-label={
          [accessibleLabel ?? label, level?.label].filter(Boolean).join(" ") || pickerLabel
        }
        aria-busy={pending || undefined}
        aria-description={props.shortcut}
        className={cn(
          "group/combined flex h-8 min-w-0 max-w-full shrink items-center gap-2 rounded-full px-2.5 text-ui-sm text-foreground outline-hidden transition-colors duration-150 hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring/50 aria-expanded:bg-foreground/5 disabled:cursor-default in-[.dark]:hover:bg-white/10 in-[.dark]:aria-expanded:bg-white/10",
          !selected && "text-foreground-subtle",
          props.className,
        )}
      >
        <span
          data-composer-model-mark=""
          aria-hidden="true"
          className="flex size-3.5 shrink-0 items-center justify-center [&>*]:size-3.5"
        >
          {selected ? (
            <ModelMark
              name={selected.name}
              icon={
                selectedGroup?.logo && (
                  <ProviderLogo logo={selectedGroup.logo} className="size-3.5" />
                )
              }
            />
          ) : (
            <BoxIcon />
          )}
        </span>
        <span
          data-composer-model-name=""
          className="min-w-0 truncate font-medium group-data-[composer-model-icon=true]/toolbar:hidden"
          title={accessibleLabel ?? label}
        >
          {label}
        </span>
        {fast?.enabled && selected && (
          <ZapIcon className="size-3.5 shrink-0 fill-current" aria-hidden="true" />
        )}
        {level && (
          <span className="flex shrink-0 items-center gap-1.5 text-foreground-subtle">
            <EffortGlyph
              count={Math.max(1, thinking.length)}
              progress={thinking.length ? (step / thinking.length) * 100 : 0}
              label={level.label}
              highspeed={/glm/i.test(label) && /highspeed|flashx/i.test(label)}
            />
          </span>
        )}
        <ChevronDownIcon
          aria-hidden="true"
          data-composer-model-chevron=""
          className={cn(
            "size-3 shrink-0 text-foreground-subtlest transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none group-data-[composer-compact=true]/combined:hidden group-data-[composer-model-icon=true]/toolbar:hidden",
            open && "rotate-180",
          )}
        />
      </button>
    </Popover.Trigger>
  );

  return (
    <MotionConfig reducedMotion="user">
      <Popover.Root open={open} onOpenChange={changeOpen} modal>
        {guide ? (
          <ControlHintTooltip
            title={guideOpen && guide ? <ModelGuideContent guide={guide} /> : pickerLabel}
            shortcut={guideOpen ? undefined : props.shortcut}
            open={open ? false : guideOpen ? true : undefined}
            align={guideOpen ? "end" : undefined}
            collisionPadding={guideOpen ? 8 : undefined}
            className={
              guideOpen
                ? "max-w-[min(28rem,var(--radix-tooltip-content-available-width))] bg-background py-0.5 pr-0.5 pl-2"
                : undefined
            }
          >
            {button}
          </ControlHintTooltip>
        ) : (
          button
        )}
        {/* 插件 webview 不向宿主冒泡，首次外部点击只关闭选择面板。 */}
        {open && provider && (
          <Portal.Root>
            <div
              aria-hidden="true"
              className="fixed inset-0 z-[19] pointer-events-auto [app-region:no-drag]"
            />
          </Portal.Root>
        )}
        <AnimatePresence>
          {open && (
            <Popover.Portal forceMount>
              <Popover.Content
                asChild
                forceMount
                side={props.side ?? "top"}
                align={props.align ?? "start"}
                sideOffset={10}
                collisionPadding={12}
                onOpenAutoFocus={(event) => {
                  event.preventDefault();
                  const panel = event.target as HTMLElement;
                  const list = panel.querySelector<HTMLElement>("[data-composer-model-list]");
                  const row =
                    list?.querySelector<HTMLElement>(
                      '[aria-selected="true"]:not([aria-disabled="true"])',
                    ) ??
                    list?.querySelector<HTMLElement>('[role="option"]:not([aria-disabled="true"])');
                  (
                    row ??
                    panel.querySelector<HTMLElement>("button:not(:disabled)") ??
                    panel
                  ).focus();
                }}
                onCloseAutoFocus={(event) => {
                  if (!focusSelectorOnClose) return;
                  event.preventDefault();
                  if (
                    shouldRestoreChatInputFocusAfterPickerClose({
                      isCoarseTouchDevice: isCoarseTouchDevice(),
                    })
                  ) {
                    document.querySelector<HTMLElement>(focusSelectorOnClose)?.focus();
                  }
                }}
              >
                <motion.div
                  data-ai-model-selector="panel"
                  data-testid="composer-model-panel"
                  aria-label={pickerLabel}
                  initial={{ opacity: 0, scale: 0.97, y: 4 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ duration: reduce ? 0 : 0.16, ease: EASE_OUT }}
                  exit={{
                    opacity: 0,
                    scale: 0.97,
                    y: 4,
                    transition: { duration: reduce ? 0 : 0.12, ease: EASE_OUT },
                  }}
                  className="z-[60] flex w-80 max-w-[calc(100vw-1.5rem)] max-h-(--radix-popover-content-available-height) origin-(--radix-popover-content-transform-origin) flex-col overflow-hidden rounded-2xl bg-popover p-1 text-foreground shadow-[0_8px_24px_-8px_rgb(0_0_0/0.18)] ring-1 ring-black/10 outline-hidden in-[.dark]:ring-white/10 [app-region:no-drag]"
                >
                  {error && (
                    <div role="alert" className="px-2 py-1 text-ui-sm text-destructive">
                      {error}
                    </div>
                  )}
                  {pending && (
                    <span
                      className="flex items-center gap-2 px-2 py-1 text-ui-sm text-foreground-subtle"
                      role="status"
                      data-testid="composer-provider-loading"
                    >
                      <LoadingIcon className="size-3.5" aria-hidden="true" />
                      {intl.formatMessage({ id: "common.loading" })}
                    </span>
                  )}
                  <div className="flex min-h-0 flex-col">
                    <ScrollFadeViewport
                      inert={pending || undefined}
                      data-composer-provider-list
                      className="min-h-0 max-h-72 flex-initial"
                      data-composer-model-list
                    >
                      {groups.length > 0 ? (
                        <RovingFocusGroup.Root asChild orientation="vertical" loop>
                          <div
                            role="listbox"
                            aria-label={intl.formatMessage({ id: "chat.toolbar.combined.models" })}
                          >
                            {groups.map((group) => (
                              <div
                                key={group.key}
                                role="group"
                                aria-labelledby={
                                  showGroups ? testId("model-group-label", group.key) : undefined
                                }
                              >
                                {showGroups &&
                                  (provider ? (
                                    <button
                                      type="button"
                                      className="flex min-h-7 w-full items-center gap-2 rounded-lg px-2.5 text-left text-ui-xs font-medium text-foreground-subtle hover:bg-foreground/5 disabled:hover:bg-transparent"
                                      id={testId("model-group-label", group.key)}
                                      data-testid={testId(TID_CHAT_MODEL_SELECT_GROUP, group.key)}
                                      data-model-provider-key={group.key}
                                      data-model-provider-selected={
                                        group.key === selectedGroup?.key || undefined
                                      }
                                      aria-label={[group.label, group.labelBadge]
                                        .filter(Boolean)
                                        .join(" ")}
                                      aria-pressed={group.key === selectedGroup?.key}
                                      aria-busy={pending || undefined}
                                      disabled={blocked || group.connection?.disabled}
                                      onClick={() => props.provider?.onSelect(group)}
                                    >
                                      <ProviderLogo
                                        logo={group.logo}
                                        className="size-3.5 shrink-0 rounded-sm"
                                      />
                                      <span className="min-w-0 truncate">{group.label}</span>
                                      {group.labelBadge && (
                                        <span
                                          data-provider-access-badge=""
                                          className="max-w-[60%] truncate rounded-full bg-surface px-1 text-foreground-subtle"
                                          title={group.labelBadge}
                                        >
                                          {group.labelBadge}
                                        </span>
                                      )}
                                    </button>
                                  ) : (
                                    <p
                                      id={testId("model-group-label", group.key)}
                                      className="px-2.5 py-1 text-ui-xs font-medium text-foreground-subtle"
                                    >
                                      {group.label}
                                    </p>
                                  ))}
                                {group.items.map((item) => {
                                  const rowSelected =
                                    group.key === selectedGroup?.key && item.value === value;
                                  return (
                                    <ModelChoice
                                      key={item.key}
                                      item={item}
                                      group={group}
                                      selected={rowSelected}
                                      disabled={blocked || Boolean(group.connection?.disabled)}
                                      description={
                                        item.lockedReason ??
                                        item.description ??
                                        [
                                          group.label,
                                          group.labelBadge,
                                          item.contextWindow &&
                                            intl.formatMessage(
                                              {
                                                id: "settings.modelProvider.contextWindowBadgeLabel",
                                              },
                                              { value: format.format(item.contextWindow) },
                                            ),
                                        ]
                                          .filter(Boolean)
                                          .join(" · ")
                                      }
                                      onChoose={() => {
                                        if (!rowSelected) {
                                          if (
                                            provider &&
                                            group.key !== selectedGroup?.key &&
                                            (selectedGroup || group.connection)
                                          ) {
                                            props.provider?.onSelect(group, item.value);
                                          } else {
                                            props.onChange(item.value);
                                          }
                                        }
                                        if (closeOnSelect) changeOpen(false);
                                      }}
                                    />
                                  );
                                })}
                              </div>
                            ))}
                          </div>
                        </RovingFocusGroup.Root>
                      ) : (
                        <div className="px-2 py-3 text-ui-sm text-foreground-subtle" role="status">
                          {intl.formatMessage({ id: "chat.toolbar.model.empty" })}
                        </div>
                      )}
                    </ScrollFadeViewport>
                    {levels.length > 0 ? (
                      <EffortTrack
                        levels={levels}
                        value={levelIndex}
                        label={effortLabel}
                        disabled={blocked || levels.length < 2}
                        onChange={(index) => {
                          const next = levels[index];
                          if (next) props.effort?.onChange(next.value);
                        }}
                        heading={
                          <div className="mb-2 flex min-h-5 items-center justify-between gap-2">
                            <p className="text-ui-sm font-medium text-foreground">{effortLabel}</p>
                            <div className="flex min-w-0 items-center gap-1.5">
                              {levels.length > 1 ? (
                                <span
                                  data-testid="composer-effort-shortcut"
                                  title={effort?.shortcut}
                                  className="text-ui-xs text-foreground-subtlest [@media(hover:none)]:hidden"
                                >
                                  {intl.formatMessage({ id: "chat.toolbar.effort.adjust" })}
                                </span>
                              ) : (
                                <span
                                  data-testid="composer-thought-value"
                                  className="text-ui-sm text-foreground-subtle"
                                >
                                  {level?.label ?? "—"}
                                </span>
                              )}
                              {actions}
                            </div>
                          </div>
                        }
                        hint={
                          level
                            ? intl.formatMessage(
                                { id: "chat.toolbar.effort." + effortHintKey(level.value) },
                                { level: level.label },
                              )
                            : ""
                        }
                      />
                    ) : (fast && selected) || onManageModels || props.actions?.length ? (
                      <div className="mx-1.5 mt-1 flex shrink-0 items-center justify-end gap-2 border-t border-border/55 py-1">
                        {props.actions?.map((action) => (
                          <button
                            key={action.key}
                            type="button"
                            disabled={blocked}
                            className="flex min-h-8 min-w-0 flex-1 items-center gap-2 rounded-xl px-2 text-ui-base hover:bg-foreground/5"
                            data-model-footer-action={action.key}
                            data-model-footer-action-selected={action.selected || undefined}
                            onClick={() => {
                              changeOpen(false);
                              action.onSelect();
                            }}
                          >
                            <span className="min-w-0 flex-1 truncate text-left">
                              {action.label}
                            </span>
                            {action.selected && (
                              <CheckIcon className="size-4 shrink-0 text-foreground-subtle" />
                            )}
                          </button>
                        ))}
                        {actions}
                      </div>
                    ) : null}
                  </div>
                </motion.div>
              </Popover.Content>
            </Popover.Portal>
          )}
        </AnimatePresence>
      </Popover.Root>
    </MotionConfig>
  );
}

export default memo(AIModelSelector);

function ModelGuideContent({ guide }: { guide: ModelGuide }) {
  return (
    <span
      role="status"
      className="flex min-w-0 items-start gap-1.5"
      data-model-guide
      data-testid={TID_CHAT_MODEL_GUIDE}
    >
      {/* 行高与关闭按钮同高：单行时居中，多行时关闭按钮停在第一行右侧。 */}
      <span className="min-w-0 break-words text-ui-sm/5">{guide.message}</span>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className="shrink-0 rounded-full text-foreground-subtle"
        aria-label={guide.dismissLabel}
        data-testid={TID_CHAT_MODEL_GUIDE_DISMISS}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          guide.onDismiss();
        }}
      >
        <XIcon aria-hidden="true" />
      </Button>
    </span>
  );
}
