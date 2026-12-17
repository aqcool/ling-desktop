import { HoldToAllow } from "@/components/kokonutui/ai-tool-approval.js";
import AIToolApproval from "@/components/kokonutui/ai-tool-approval.js";
import { modeTriggerColor } from "@/chat-input-toolbar/display-help.js";
import { useYoloModeConfirmation } from "@/hooks/useConfirmDialog.js";
import { useToolPresentationHostCapabilities } from "@/hooks/useToolPresentationHostCapabilities.js";
import { ToolPresentationCapabilitiesProvider } from "@/ToolCallBlocks/presentationCapabilities.js";
import { ToolCallBlock } from "@/ToolCallBlocks.js";
/* eslint-disable max-lines */
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import {
  OFFICIAL_CUA_PERMISSION_RULE_TOOL_NAME,
  type LingPermissionOption,
  type LingPermissionRequest,
  type LingProvider,
} from "@ling/shared";
import { resolveModeOptionIcon } from "@/chat-input-toolbar/display.js";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "@/components/ui/dropdown-menu.js";
import {
  MAX_PERMISSION_FEEDBACK_CHARS,
  PERMISSION_FULL_ACCESS_OPTION_ID,
  PERMISSION_GUARDED_OPTION_ID,
} from "@ling/shared/ling-protocol-v4";
import { ActionButton, Button } from "@/components/ui/button.js";
import { cn } from "@/components/lib/utils.js";
import { Textarea } from "@/components/ui/textarea.js";
import { isImeComposingKeyEvent } from "@/lib/imeComposition.js";
import {
  resolveMobileInputTextSizeClassName,
  shouldAvoidIosInputFocusZoom,
  useIsMobileTextInputViewport,
} from "@/lib/mobileTextInput.js";
import {
  getPermissionOptionDisplayKind,
  getPermissionRequestPreview,
  shouldPreferPermissionOptionName,
  sortPermissionOptions,
  type PermissionRequestScope,
} from "@/lib/permissionRequest.js";
import type { TaskChatToolCall } from "@/lib/taskChatMessageTypes.js";
import {
  readRawToolCallFileSummaries,
  type ToolCallBlockRenderContext,
} from "@/ToolCallBlocks/shared.js";
import { isPlainRecord, readRawToolCallInput } from "@/ToolCallBlocks/fileSummaryTypes.js";
import { ToolLayout } from "@/ToolCallBlocks/ToolLayout.js";
import { EditToolCallBlock } from "@/ToolCallBlocks/renderers/edit.js";
import { ExecuteToolCallBlock } from "@/ToolCallBlocks/renderers/execute.js";
import { FallbackToolCallBlock } from "@/ToolCallBlocks/renderers/fallback.js";
import { WebFetchToolCallBlock } from "@/ToolCallBlocks/renderers/web-fetch.js";
import { SearchToolCallBlock } from "@/ToolCallBlocks/renderers/search.js";
import { SkillToolCallBlock } from "@/ToolCallBlocks/renderers/skill.js";
import { resolveToolCallIdentity } from "@/lib/toolIdentity.js";
import { InteractionRequestOriginBadge } from "@/InteractionRequestOriginBadge.js";

import { useLingStoreWithDefault } from "@/store/StoreProvider.js";
import { DEFAULT_CODE_PREVIEW_SETTINGS } from "@/lib/codePreviewSettings.js";
import { useLingIntl } from "./i18n/IntlProvider.js";
import { ChevronDownIcon, Info, WrenchIcon } from "lucide-react";

const MCP_PERMISSION_TOOL_ICON = <WrenchIcon className="size-4 shrink-0 text-foreground-subtle" />;

type PermissionBlockKind =
  | "edit"
  | "execute"
  | "mcp"
  | "web-fetch"
  | "search"
  | "skill"
  | "fallback";

interface PermissionBlockInteraction {
  canToggle: boolean;
  forceOpen: boolean;
}

interface PermissionRuleScope {
  display: string;
  truncated: boolean;
}

const PERMISSION_RULE_SCOPE_MAX_DISPLAY_CHARS = 160;
const NON_USER_FACING_PERMISSION_REASONS = new Set([
  "High risk tools require explicit approval",
  "Tool has side effects and requires approval",
]);

function formatPermissionRuleScope(content: string): PermissionRuleScope {
  const lineBreakIndex = content.search(/\r?\n/);
  const firstLine = lineBreakIndex === -1 ? content : content.slice(0, lineBreakIndex);
  const truncated =
    lineBreakIndex !== -1 || firstLine.length > PERMISSION_RULE_SCOPE_MAX_DISPLAY_CHARS;

  const suffix = " …";
  const visible = firstLine
    .slice(0, PERMISSION_RULE_SCOPE_MAX_DISPLAY_CHARS - suffix.length)
    .trimEnd();
  return { display: `${visible}${suffix}`, truncated };
}

function readPermissionRuleScopes(option: LingPermissionOption): PermissionRuleScope[] {
  const scopes: PermissionRuleScope[] = [];
  for (const update of option.response?.permissionUpdates ?? []) {
    if (update.type !== "addRules" || update.behavior !== "allow") continue;
    for (const rule of update.rules) {
      if (rule.toolName.toLowerCase() !== "bash") continue;
      const content = rule.ruleContent?.trim();
      if (!content?.endsWith(":*")) continue;
      scopes.push(formatPermissionRuleScope(content.slice(0, -2)));
    }
  }
  return scopes.slice(0, 5);
}

function isOfficialCuaProjectPermission(option: LingPermissionOption): boolean {
  return (option.response?.permissionUpdates ?? []).some(
    (update) =>
      update.type === "addRules" &&
      update.behavior === "allow" &&
      update.rules.some((rule) => rule.toolName === OFFICIAL_CUA_PERMISSION_RULE_TOOL_NAME),
  );
}

function InlinePermissionPrefixScopes({ scopes }: { scopes: readonly PermissionRuleScope[] }) {
  if (scopes.length === 0) return null;
  return (
    <span
      className="flex min-w-0 flex-1 basis-48 flex-col gap-1"
      data-permission-rule-scopes="true"
      data-permission-rule-prefixes="true"
    >
      {scopes.map((scope, index) => (
        <code
          key={`${scope.display}:${index}`}
          className="min-w-0 whitespace-pre-wrap break-all font-mono text-ui-base leading-5 text-foreground-subtle"
          data-permission-rule-scope="prefix"
          data-permission-rule-scope-truncated={scope.truncated ? "true" : undefined}
        >
          {scope.display}
        </code>
      ))}
    </span>
  );
}

function getOptionLabelMessageId(kind: string): string | null {
  switch (getPermissionOptionDisplayKind(kind)) {
    case "allowOnce":
      return "chat.permission.approve";
    case "allowAlways":
      return "chat.permission.approveAlways";
    case "rejectOnce":
      return "chat.permission.deny";
    case "rejectAlways":
      return "chat.permission.denyAlways";
    default:
      return null;
  }
}

const PROVIDER_PERMISSION_OPTION_NAME_LABELS: Partial<
  Record<LingProvider, Record<string, string>>
> = {
  pi: {
    // Pi 发来的项目级记忆授权文案是英文原文。
    // 这里把已知 provider-native 权限文案统一归一到 i18n，避免被当成自定义选项直出英文。
    "always allow in this project": "chat.permission.allowForProject",
  },
};

interface PermissionOptionNameMessageIds {
  label: string;
  /** 按 name 命中时可覆盖 kind 推导的描述：会话级选项不能沿用「相同请求不再询问」的项目级文案。 */
  description?: string;
}

const GLOBAL_PERMISSION_OPTION_NAME_LABELS: Record<string, PermissionOptionNameMessageIds> = {
  "full access": {
    label: "chat.permission.fullAccess",
    description: "chat.permission.fullAccess.description",
  },
  "always allow in this project": { label: "chat.permission.allowForProject" },
  "always allow computer use in this project": { label: "chat.permission.cua.allowForProject" },
};

function getProviderOptionNameMessageIds(
  provider: LingProvider | undefined,
  name: string,
): PermissionOptionNameMessageIds | null {
  const normalizedName = name.trim().replace(/\s+/g, " ").toLowerCase();
  const global = GLOBAL_PERMISSION_OPTION_NAME_LABELS[normalizedName];
  if (global) {
    return global;
  }
  const providerLabel = provider
    ? PROVIDER_PERMISSION_OPTION_NAME_LABELS[provider]?.[normalizedName]
    : undefined;
  return providerLabel ? { label: providerLabel } : null;
}

function getOptionDescriptionMessageId(kind: string, scope: PermissionRequestScope): string | null {
  switch (getPermissionOptionDisplayKind(kind)) {
    case "allowOnce":
      return "chat.permission.allowOnce.description";
    case "allowAlways":
      return `chat.permission.allowAlways.description.${scope}`;
    case "rejectOnce":
      return "chat.permission.denyOnce.description";
    case "rejectAlways":
      return `chat.permission.denyAlways.description.${scope}`;
    default:
      return null;
  }
}

function readNonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function readUserFacingPermissionReason(value: unknown): string | null {
  const reason = readNonEmptyString(value);
  // 通用权限策略原因用于协议诊断，不是能帮助用户判断本次操作的具体说明。
  // 之前 UI 无差别展示 reason，导致权限弹窗重复出现和“等待确认”语义相同的英文文案。
  return reason && !NON_USER_FACING_PERMISSION_REASONS.has(reason) ? reason : null;
}

function getPermissionDisplayReason(request: LingPermissionRequest): string | null {
  const rawInput = readRawToolCallInput(request.raw);
  const inputReason = isPlainRecord(rawInput)
    ? (readUserFacingPermissionReason(rawInput.description) ??
      readUserFacingPermissionReason(rawInput.reason) ??
      readUserFacingPermissionReason(rawInput.summary))
    : null;
  const rawReason = isPlainRecord(request.raw)
    ? readUserFacingPermissionReason(request.raw.reason)
    : null;

  return inputReason ?? readUserFacingPermissionReason(request.description) ?? rawReason;
}

function getMcpPermissionToolName(toolCall: TaskChatToolCall): string | null {
  const rawToolName = isPlainRecord(toolCall.raw)
    ? (readNonEmptyString(toolCall.raw.toolName) ?? readNonEmptyString(toolCall.raw.tool_name))
    : null;
  const toolName =
    readNonEmptyString(toolCall.toolName) ??
    rawToolName ??
    readNonEmptyString(toolCall.kind) ??
    readNonEmptyString(toolCall.title);

  return toolName?.startsWith("mcp__") ? toolName : null;
}

function getMcpPermissionReason(toolCall: TaskChatToolCall): string | null {
  return isPlainRecord(toolCall.raw) ? readNonEmptyString(toolCall.raw.reason) : null;
}

function resolvePermissionBlockKind(
  preview: ReturnType<typeof getPermissionRequestPreview>,
  toolCall: TaskChatToolCall,
  rawFileSummaries: ToolCallBlockRenderContext["rawFileSummaries"],
): PermissionBlockKind {
  if (rawFileSummaries.length > 0 || preview.fileChanges.length > 0) {
    return "edit";
  }

  const identity = resolveToolCallIdentity(toolCall);

  if (getMcpPermissionToolName(toolCall)) {
    // MCP 权限请求不是普通未知工具；以前走 fallback 会把 raw JSON 摊开，并把工具名显示两次。
    // 这里单独展示 MCP 名称和协议里的 reason，避免用户在审批时读调试 payload。
    return "mcp";
  }

  // 权限弹窗之前单独猜 kind/title/rawInput.skill，和聊天区分流规则会漂移。
  // 这里复用固定 tool identity，让 Skill 权限请求在确认前后都走同一套语义。
  if (identity.family === "skill") {
    return "skill";
  }

  if (identity.family === "web-fetch") return "web-fetch";
  if (identity.family === "search") {
    // WebFetch/WebSearch 权限请求以前落到 fallback，会把整包 toolCall JSON 打出来。
    // 这里和聊天区一样走 search renderer，只展示用户关心的 URL/query 摘要。
    return "search";
  }

  if (preview.command) {
    return "execute";
  }

  return "fallback";
}

function getPermissionBlockInteraction(blockKind: PermissionBlockKind): PermissionBlockInteraction {
  switch (blockKind) {
    case "edit":
      return {
        canToggle: false,
        forceOpen: false,
      };
    case "mcp":
    case "skill":
    case "web-fetch":
    case "search":
    case "execute":

    case "fallback":
      return {
        canToggle: false,
        forceOpen: true,
      };
  }
}

function buildPermissionToolCall(
  request: LingPermissionRequest,
  preview: ReturnType<typeof getPermissionRequestPreview>,
): TaskChatToolCall {
  const rawInput = readRawToolCallInput(request.raw);

  return {
    toolId: `permission:${request.requestId}`,
    kind: request.kind,
    title: request.title ?? request.description ?? preview.title,
    input: rawInput ?? preview.command ?? request.raw,
    status: "completed",
    raw: request.raw,
  };
}

function buildPermissionBlockContext(
  toolCall: TaskChatToolCall,
  rawFileSummaries: ToolCallBlockRenderContext["rawFileSummaries"],
  workspacePath: string,
  blockKind: PermissionBlockKind,
  kindLabelOverride: ReactNode,
  theme: ToolCallBlockRenderContext["theme"],
  codePreviewSettings: ToolCallBlockRenderContext["codePreviewSettings"],
): ToolCallBlockRenderContext {
  const { canToggle, forceOpen } = getPermissionBlockInteraction(blockKind);

  return {
    nestedToolRenderer: ToolCallBlock,
    toolCallNode: {
      toolCall,
      childToolCalls: [],
    } as ToolCallBlockRenderContext["toolCallNode"],
    workspacePath,
    // store 耦合剥离：展示组件不再自取 store，主题/代码预览设置由对话框宿主注入。
    theme,
    codePreviewSettings,
    displayModel: {
      inlinePreview: { type: "none" },
      planResult: null,
      viewerSource: null,
      viewerLabelId: "codeViewer.viewCode",
      showSummaryFileLink: false,
      showInput: false,
      showOutput: false,
      showKind: false,
    },
    viewerSource: null,
    rawFileSummaries,
    // 权限弹窗等待用户确认时工具还没有执行，不能复用 running 状态。
    // 之前 Bash 权限会显示“执行中”并带 loading，遮住真正的申请原因。
    isRunning: false,
    // 权限预览使用合成 completed 节点，必须显式区分，避免误报“没有输出”。
    isPermissionPreview: true,
    statusLabel: "",
    childToolList: null,
    showIcon: true,
    kindLabelOverride,
    canToggle,
    forceOpen,
    onOpenCodeViewer: undefined,
    onOpenBrowserUrl: undefined,
  };
}

function McpPermissionBlock(context: ToolCallBlockRenderContext) {
  const { toolCall } = context.toolCallNode;
  const toolName = getMcpPermissionToolName(toolCall) ?? toolCall.title ?? toolCall.kind;
  const reason = getMcpPermissionReason(toolCall);
  const hasKindLabelOverride = context.kindLabelOverride != null;
  const primaryText = useMemo(
    () =>
      hasKindLabelOverride ? (
        <span className="min-w-0 truncate text-foreground-subtle">{toolName}</span>
      ) : reason ? (
        <span className="min-w-0 truncate text-foreground-subtle">{reason}</span>
      ) : null,
    [hasKindLabelOverride, reason, toolName],
  );

  return (
    <ToolLayout
      toolId={toolCall.toolId}
      icon={MCP_PERMISSION_TOOL_ICON}
      showIcon={context.showIcon !== false}
      canToggle={false}
      kindLabel={context.kindLabelOverride ?? toolName}
      primaryText={primaryText}
      isRunning={context.isRunning}
      content={null}
    />
  );
}

/**
 * 保存确认窗：聚焦滚动区里最后一个控件（区内只有展开钮与脚本开关）。区不在或没有控件即返回 false，
 * 交回选项列表自己的循环。
 */

export function PermissionDialog({
  request,
  onRespond,
  workspacePath,
  workspaceIdentity,
  remoteSessionId,

  provider,
  isWebRemoteControl = false,
  responding = false,
  responseError,
  permissionMode,
  committedMode,
  modeSwitch,
}: {
  request: LingPermissionRequest;
  responding?: boolean;
  permissionMode?: string;
  committedMode?: "guarded" | "yolo";
  modeSwitch?: "choose" | "fullAccessOnly";
  responseError?: string;

  onRespond: (
    requestId: string,
    option: LingPermissionOption,
    feedback?: string,
    content?: Record<string, unknown>,
  ) => void;
  workspacePath: string;

  workspaceIdentity?: string;
  remoteSessionId?: string;

  provider?: LingProvider;
  isWebRemoteControl?: boolean;
}) {
  const { intl } = useLingIntl();
  const [pickedMode, setPickedMode] = useState<"guarded" | "yolo">("guarded");
  const canPickMode =
    !committedMode &&
    modeSwitch === "choose" &&
    permissionMode !== "guarded" &&
    permissionMode !== "yolo";
  const targetMode = committedMode ?? (canPickMode ? pickedMode : "yolo");
  const modeLabel = (mode: "guarded" | "yolo") =>
    intl.formatMessage({
      id: mode === "guarded" ? "mode.label.pi.guarded" : "mode.label.pi.yolo",
    });
  const switchLabel = (mode: string) =>
    intl.formatMessage({ id: "chat.permission.allowAndSwitch" }, { mode });
  // 可选模式是独立控件；固定模式在完整句子的占位位置显示带颜色的徽标。
  const [switchBeforeMode, switchAfterMode] = intl
    .formatMessage({ id: "chat.permission.allowAndSwitch" })
    .split("{mode}");
  const TargetIcon = resolveModeOptionIcon(targetMode);
  const confirmMode = useYoloModeConfirmation(
    JSON.stringify([
      workspacePath,
      workspaceIdentity,
      remoteSessionId,
      request.taskId,
      request.requestId,
      responding,
    ]),
    modeSwitch === "fullAccessOnly" ? "guarded" : permissionMode,
  );
  const presentationCapabilities = useToolPresentationHostCapabilities(workspacePath);
  const isMobileTextInputViewport = useIsMobileTextInputViewport();
  // Bug 根因：反馈输入也会渲染在手机 Web 远控的 PermissionDialog 中，14px 输入框聚焦时会触发 iOS 页面放大。
  // 与 composer 复用同一套视口判断和 16px 兼容 token，桌面和非远控 Web 保持原有字号。
  const avoidIosInputFocusZoom = shouldAvoidIosInputFocusZoom({
    isMobileTextInputViewport,
    isWebRemoteControl,
  });
  // M5②.5 store 耦合剥离：主题/代码预览设置在宿主处取 store，向下走 props/render context。
  const theme = useLingStoreWithDefault((state) => state.theme, "system");
  const codePreviewSettings = useLingStoreWithDefault(
    (state) => state.codePreviewSettings,
    DEFAULT_CODE_PREVIEW_SETTINGS,
  );

  const orderedOptions = useMemo(() => sortPermissionOptions(request.options), [request.options]);
  const preview = useMemo(() => getPermissionRequestPreview(request), [request]);
  const toolCall = useMemo(() => buildPermissionToolCall(request, preview), [preview, request]);
  const rawFileSummaries = useMemo(
    () =>
      // 权限弹窗之前只认 preview.fileChanges，Write 请求如果只带 file_path/content，
      // 这里就会丢失文件摘要；改成复用聊天区同一套 edit 解析，避免两个入口展示结果不一致。
      readRawToolCallFileSummaries(toolCall.raw, {
        kind: toolCall.kind,
        title: toolCall.title,
        input: toolCall.input,
        output: toolCall.output,
        raw: toolCall.raw,
      }),
    [toolCall],
  );
  const blockKind = useMemo(
    () => resolvePermissionBlockKind(preview, toolCall, rawFileSummaries),
    [preview, rawFileSummaries, toolCall],
  );
  const blockContext = useMemo(
    () =>
      buildPermissionBlockContext(
        toolCall,
        rawFileSummaries,
        workspacePath,
        blockKind,
        intl.formatMessage({ id: "chat.permission.awaitingApproval" }),
        theme,
        codePreviewSettings,
      ),
    [blockKind, codePreviewSettings, intl, rawFileSummaries, theme, toolCall, workspacePath],
  );
  const networkTarget =
    request.kind === "sandbox_network" &&
    isPlainRecord(request.raw) &&
    typeof request.raw.host === "string" &&
    typeof request.raw.port === "number"
      ? request.raw.host + ":" + request.raw.port
      : undefined;
  const displayReason = useMemo(() => getPermissionDisplayReason(request), [request]);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [feedback, setFeedback] = useState("");
  const focusHold = useRef<string | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const feedbackInputRef = useRef<HTMLTextAreaElement | null>(null);
  const feedbackCompositionActiveRef = useRef(false);
  const feedbackInputFocusedRef = useRef(false);
  const denyOption = useMemo(
    () =>
      orderedOptions.find((option) =>
        getPermissionOptionDisplayKind(option.kind).startsWith("reject"),
      ),
    [orderedOptions],
  );
  const feedbackOption = !networkTarget && request.freeText === true ? denyOption : undefined;
  const hasFeedbackInput = Boolean(feedbackOption);
  const feedbackIndex = orderedOptions.length;
  const selectableCount = orderedOptions.length + (hasFeedbackInput ? 1 : 0);
  const isFeedbackSelected = hasFeedbackInput && selectedIndex === feedbackIndex;

  useEffect(() => {
    setSelectedIndex(0);
    setPickedMode("guarded");
    setFeedback("");
  }, [request.requestId]);

  useEffect(() => {
    if (orderedOptions.length === 0) {
      return;
    }
    if (feedbackInputFocusedRef.current) {
      return;
    }

    // 反馈输入框新增后，旧的 RAF 可能在用户获得输入焦点后才回调，重新抢回选项焦点。
    // 回调执行时再次确认焦点状态，避免打断用户输入。
    const frameId = requestAnimationFrame(() => {
      if (!feedbackInputFocusedRef.current) {
        // 快捷键可能先切换选项，等新按钮挂载后再交接焦点，避免把长按指向上一次选择。
        const hold = rootRef.current?.querySelector<HTMLElement>("[data-hold-approval]");
        const pending = focusHold.current;
        focusHold.current = null;
        if (
          hold &&
          (hold === document.activeElement || pending === request.requestId + ":" + selectedIndex)
        )
          hold.focus();
        else if (isFeedbackSelected) feedbackInputRef.current?.focus();
        else optionRefs.current[selectedIndex]?.focus();
      }
    });

    return () => {
      cancelAnimationFrame(frameId);
    };
  }, [isFeedbackSelected, orderedOptions.length, request.requestId, selectedIndex]);

  const moveSelection = useCallback(
    (direction: 1 | -1) => {
      if (selectableCount === 0) {
        return;
      }

      feedbackInputFocusedRef.current = false;
      setSelectedIndex(
        (currentIndex) => (currentIndex + direction + selectableCount) % selectableCount,
      );
    },
    [selectableCount],
  );

  const requiresHold = useCallback(
    (option: LingPermissionOption) =>
      (blockKind === "execute" ||
        blockKind === "edit" ||
        getMcpPermissionReason(toolCall) === "High risk tools require explicit approval") &&
      getPermissionOptionDisplayKind(option.kind).startsWith("allow"),
    [blockKind, toolCall],
  );
  const holdOption = orderedOptions[selectedIndex];
  const respondWithOption = useCallback(
    (option: LingPermissionOption, held = false) => {
      // 所选子代理模型已不可用：放行要等用户换一个，与「配置」弹层的 Apply 同一条规则。
      if (responding) return;
      // 数字快捷键、回车和点选必须走同一确认路径，避免绕过长按。
      if (!held && requiresHold(option)) {
        const index = orderedOptions.indexOf(option);
        if (index === selectedIndex)
          rootRef.current?.querySelector<HTMLElement>("[data-hold-approval]")?.focus();
        else {
          focusHold.current = request.requestId + ":" + index;
          setSelectedIndex(index);
        }
        return;
      }
      const selectedKind = getPermissionOptionDisplayKind(option.kind);
      const trimmedFeedback = selectedKind.startsWith("reject") ? feedback.trim() : "";

      const switchMode = option.optionId === PERMISSION_FULL_ACCESS_OPTION_ID;
      if (switchMode && targetMode === "guarded")
        option = { ...option, optionId: PERMISSION_GUARDED_OPTION_ID };
      confirmMode(switchMode ? targetMode : "unchanged", () => {
        onRespond(request.requestId, option, trimmedFeedback || undefined);
      });
    },
    [
      confirmMode,
      targetMode,
      feedback,

      requiresHold,
      selectedIndex,
      orderedOptions,
      onRespond,

      request.requestId,
      responding,
    ],
  );

  const submitFeedback = useCallback(() => {
    // 提交前 trim：CLI broker 对空白 freeText 落普通 deny，不能把纯空白当反馈。
    const trimmedFeedback = feedback.trim();
    if (responding || !feedbackOption || !trimmedFeedback) {
      return;
    }
    onRespond(request.requestId, feedbackOption, trimmedFeedback);
  }, [feedback, feedbackOption, onRespond, request.requestId, responding]);

  const confirmSelection = useCallback(() => {
    if (isFeedbackSelected) {
      submitFeedback();
      return;
    }
    const selectedOption = orderedOptions[selectedIndex];
    if (selectedOption) respondWithOption(selectedOption);
  }, [isFeedbackSelected, orderedOptions, respondWithOption, selectedIndex, submitFeedback]);

  const handleFeedbackKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
      event.stopPropagation();
      if (
        isImeComposingKeyEvent({
          compositionActive: feedbackCompositionActiveRef.current,
          nativeEvent: event.nativeEvent,
        })
      ) {
        return;
      }
      if (event.key === "ArrowUp" || event.key === "ArrowDown" || event.key === "Tab") {
        event.preventDefault();
        moveSelection(event.key === "ArrowUp" || (event.key === "Tab" && event.shiftKey) ? -1 : 1);
        return;
      }
      if (event.key === "Enter") {
        event.preventDefault();
        submitFeedback();
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        feedbackInputRef.current?.blur();
      }
    },
    [moveSelection, submitFeedback],
  );

  const handleOptionKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLButtonElement>) => {
      if (hasFeedbackInput && event.key === String(feedbackIndex + 1)) {
        event.preventDefault();
        setSelectedIndex(feedbackIndex);
        return;
      }
      if (event.key === "1" || event.key === "2" || event.key === "3") {
        const shortcutIndex = Number(event.key) - 1;
        const shortcutOption = orderedOptions[shortcutIndex];
        if (!shortcutOption) {
          return;
        }

        event.preventDefault();
        setSelectedIndex(shortcutIndex);
        respondWithOption(shortcutOption);
        return;
      }

      switch (event.key) {
        case "ArrowUp":
        case "ArrowLeft":
          event.preventDefault();
          moveSelection(-1);
          return;
        case "ArrowDown":
        case "ArrowRight":
          event.preventDefault();
          moveSelection(1);
          return;
        case "Tab":
          if (!event.shiftKey && event.currentTarget.dataset.testid === "permission-allow-switch") {
            const picker = event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(
              '[data-testid="permission-target-picker"]',
            );
            if (picker) {
              event.preventDefault();
              picker.focus();
              return;
            }
          }
          // 长命令新增了阅读按钮，旧的选项循环会困住焦点；第一项反向 Tab 交还浏览器，
          // 按 DOM 顺序进入上方命令按钮，其正向 Tab 自然回到当前第一项，不触发授权。
          if (
            event.shiftKey &&
            optionRefs.current.indexOf(event.currentTarget) === 0 &&
            rootRef.current?.querySelector("[data-command-preview-toggle]")
          ) {
            return;
          }

          event.preventDefault();
          moveSelection(event.shiftKey ? -1 : 1);
          return;
        case "Enter":
          event.preventDefault();
          confirmSelection();
          return;
        default:
          return;
      }
    },
    [
      confirmSelection,
      feedbackIndex,
      hasFeedbackInput,

      moveSelection,
      orderedOptions,
      respondWithOption,
    ],
  );

  const PermissionBlock =
    blockKind === "edit"
      ? EditToolCallBlock
      : blockKind === "mcp"
        ? McpPermissionBlock
        : blockKind === "skill"
          ? SkillToolCallBlock
          : blockKind === "web-fetch"
            ? WebFetchToolCallBlock
            : blockKind === "search"
              ? SearchToolCallBlock
              : blockKind === "execute"
                ? ExecuteToolCallBlock
                : FallbackToolCallBlock;
  return (
    <AIToolApproval ref={rootRef} className="relative z-1 shrink-0">
      <div className="flex flex-col gap-3 p-3">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-ui-base font-medium leading-tight text-foreground-subtle">
              {intl.formatMessage({ id: "chat.permission.title" })}
            </p>
            <InteractionRequestOriginBadge origin={request.origin} />
          </div>
          {networkTarget ? (
            <p className="break-all text-ui-base text-foreground">
              {intl.formatMessage({ id: "chat.permission.network" }, { target: networkTarget })}
            </p>
          ) : (
            <>
              {displayReason ? (
                <p className="text-ui-base leading-5 text-foreground">{displayReason}</p>
              ) : null}
              <ToolPresentationCapabilitiesProvider value={presentationCapabilities}>
                <PermissionBlock {...blockContext} />
              </ToolPresentationCapabilitiesProvider>
            </>
          )}
        </div>

        {/* 反馈行曾被外层 gap-3 隔开；用同一 4px 视觉分组，保留 listbox 的权限选项边界。 */}
        <div className="shrink-0 space-y-1">
          <div
            role="listbox"
            aria-label={intl.formatMessage({ id: "chat.permission.title" })}
            className="space-y-1"
          >
            {orderedOptions.map((option, index) => {
              const isSelected = index === selectedIndex;
              const officialCuaProjectPermission = isOfficialCuaProjectPermission(option);
              const labelMessageId = officialCuaProjectPermission
                ? "chat.permission.cua.allowForProject"
                : option.name.trim().toLowerCase() === "always allow in this project" &&
                    preview.scope === "command"
                  ? "chat.permission.allowCommand"
                  : getOptionLabelMessageId(option.kind);
              const nameMessageIds = getProviderOptionNameMessageIds(provider, option.name);
              const baseDescriptionMessageId = officialCuaProjectPermission
                ? "chat.permission.cua.allowForProject.description"
                : labelMessageId === "chat.permission.allowCommand"
                  ? "chat.permission.allowCommand.description"
                  : (nameMessageIds?.description ??
                    getOptionDescriptionMessageId(option.kind, preview.scope));
              const descriptionMessageId = baseDescriptionMessageId;
              const fallbackLabel = labelMessageId
                ? intl.formatMessage({ id: labelMessageId })
                : null;
              const knownNameLabel = nameMessageIds
                ? intl.formatMessage({ id: nameMessageIds.label })
                : null;
              // Ling Agent 协议里 option.name 才是给用户看的真实选项文案，kind 只表示按钮语义。
              // 之前这里一律按 kind 本地化，像 switch_mode 这类不同语义但同属 allow_always 的选项，
              // 会被错误压成两条一模一样的“始终允许”。
              const preferOptionName = shouldPreferPermissionOptionName(option);
              const networkLabel =
                networkTarget &&
                (option.optionId === "allowSession"
                  ? "chat.permission.allowForSession"
                  : option.optionId === "allowOnce"
                    ? "chat.permission.networkOnce"
                    : option.optionId === "deny"
                      ? "chat.permission.deny"
                      : undefined);
              const label = networkLabel
                ? intl.formatMessage({ id: networkLabel })
                : ((labelMessageId === "chat.permission.allowCommand"
                    ? fallbackLabel
                    : knownNameLabel) ??
                  (preferOptionName ? option.name : (fallbackLabel ?? option.name)));
              const description =
                networkLabel || (preferOptionName && !knownNameLabel) || !descriptionMessageId
                  ? null
                  : intl.formatMessage({ id: descriptionMessageId });
              const ruleScopes =
                getPermissionOptionDisplayKind(option.kind) === "allowAlways"
                  ? readPermissionRuleScopes(option)
                  : [];

              const switchRow =
                modeSwitch !== undefined && option.optionId === PERMISSION_FULL_ACCESS_OPTION_ID;
              const indexLabel = (
                <span
                  className={cn(
                    "w-5 shrink-0 text-ui-base font-medium self-center",
                    isSelected ? "text-foreground" : "text-foreground-subtlest",
                  )}
                >
                  {index + 1}.
                </span>
              );
              const button = (
                <ActionButton
                  key={option.optionId}
                  data-testid={switchRow ? "permission-allow-switch" : undefined}
                  // exact rule 按产品语义不展示后，E2E 不能再靠可见规则文本猜 option；
                  // 暴露规范化语义供无障碍自动化稳定选择，不泄露原始命令内容。
                  data-permission-option-kind={getPermissionOptionDisplayKind(option.kind)}
                  ref={(node) => {
                    optionRefs.current[index] = node;
                  }}
                  type="button"
                  role="option"
                  aria-label={switchRow ? switchLabel(modeLabel(targetMode)) : label}
                  aria-selected={isSelected}
                  tabIndex={isSelected ? 0 : -1}
                  onClick={() => {
                    if (isSelected || switchRow) {
                      respondWithOption(option);
                    } else {
                      setSelectedIndex(index);
                    }
                  }}
                  onFocus={() => setSelectedIndex(index)}
                  onKeyDown={handleOptionKeyDown}
                  className={cn(
                    switchRow
                      ? "inline-flex items-center gap-1 text-left text-ui-base font-medium text-foreground outline-none after:absolute after:inset-0 after:rounded-xl"
                      : "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left outline-none transition-colors focus-visible:bg-selected",
                    !switchRow && (isSelected ? "bg-selected" : "hover:bg-hover"),
                  )}
                >
                  {switchRow ? (
                    canPickMode ? (
                      intl.formatMessage({ id: "chat.permission.switchAction" })
                    ) : (
                      <>
                        {switchBeforeMode}
                        <span
                          className={cn(
                            "inline-flex items-center gap-1",
                            modeTriggerColor(targetMode),
                          )}
                        >
                          <TargetIcon className="size-4" />
                          {modeLabel(targetMode)}
                        </span>
                        {switchAfterMode}
                      </>
                    )
                  ) : (
                    <>
                      {indexLabel}
                      <span className="min-w-0 flex flex-1 flex-col">
                        <span className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
                          <span className="inline-flex items-center gap-1 text-ui-base font-medium text-foreground">
                            {label}
                          </span>
                          {ruleScopes.length > 0 ? (
                            <InlinePermissionPrefixScopes scopes={ruleScopes} />
                          ) : description ? (
                            <span className="text-ui-base leading-4 text-foreground-subtle">
                              {description}
                            </span>
                          ) : null}
                        </span>
                      </span>
                    </>
                  )}
                </ActionButton>
              );
              if (!switchRow) return button;
              // Bugfix: 模式菜单是独立按钮，不能嵌进提交按钮。旧实现的提交 button 只包住「3. 允许，并切换为」，
              // 外层 div 和它各画一层 bg-selected，叠出一块更亮的胶囊，hover 也只亮半行；说明另起一行。
              // 现在背景只由外层画，提交按钮用 after 覆盖整行作为点击区，菜单抬到覆盖层之上；
              // 序号、文案和说明沿用其他选项的两列布局，窄屏换行时说明与文案左对齐。
              return (
                <div
                  key={option.optionId}
                  className={cn(
                    "relative flex w-full items-center gap-3 rounded-xl px-3 py-2 transition-colors",
                    isSelected ? "bg-selected" : "hover:bg-hover",
                  )}
                >
                  {indexLabel}
                  <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="inline-flex items-center gap-1">
                      {button}
                      {canPickMode && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={responding}
                              data-testid="permission-target-picker"
                              data-mode={targetMode}
                              aria-label={intl.formatMessage({ id: "chat.toolbar.mode.label" })}
                              onKeyDown={(event) => {
                                if (event.key === "Tab") {
                                  event.preventDefault();
                                  optionRefs.current[event.shiftKey ? index : index + 1]?.focus();
                                }
                              }}
                              className={cn(
                                "relative z-1 h-7 gap-1 rounded-lg px-2 text-ui-base",
                                modeTriggerColor(targetMode),
                              )}
                            >
                              <TargetIcon className="size-4" />
                              {modeLabel(targetMode)}
                              <ChevronDownIcon className="size-3.5" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent side="top" align="start">
                            <DropdownMenuRadioGroup
                              value={targetMode}
                              onValueChange={(value) => {
                                if (value === "guarded" || value === "yolo") {
                                  setPickedMode(value);
                                  // 菜单只选目标；底部确认键应提交本行，而不是先前高亮的允许一次。
                                  setSelectedIndex(index);
                                }
                              }}
                            >
                              {(["guarded", "yolo"] as const).map((mode) => {
                                const Icon = resolveModeOptionIcon(mode);
                                return (
                                  <DropdownMenuRadioItem
                                    key={mode}
                                    value={mode}
                                    data-testid={`permission-target-${mode}`}
                                  >
                                    <span
                                      className={cn(
                                        "inline-flex items-center gap-1",
                                        modeTriggerColor(mode),
                                      )}
                                    >
                                      <Icon className="size-4" />
                                      {modeLabel(mode)}
                                    </span>
                                  </DropdownMenuRadioItem>
                                );
                              })}
                            </DropdownMenuRadioGroup>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </span>
                    <span className="text-ui-base leading-4 text-foreground-subtle">
                      {intl.formatMessage({ id: "chat.permission.switchProjectHint" })}
                    </span>
                  </span>
                </div>
              );
            })}
          </div>

          {feedbackOption ? (
            <div
              onClick={(event) => {
                if (event.target !== feedbackInputRef.current) {
                  feedbackInputRef.current?.focus();
                }
              }}
              className={cn(
                "flex w-full cursor-text items-center gap-3 rounded-xl px-3 py-2 transition-colors",
                isFeedbackSelected ? "bg-selected" : "hover:bg-hover",
              )}
            >
              <span
                className={cn(
                  // 匹配 textarea 的首行行高和 1px 边框；手机输入行高不同，但序号字号不变。
                  "mt-px w-5 shrink-0 self-start text-ui-base font-medium md:leading-relaxed",
                  avoidIosInputFocusZoom ? "leading-6" : "leading-5",
                  isFeedbackSelected ? "text-foreground" : "text-foreground-subtlest",
                )}
              >
                {feedbackIndex + 1}.
              </span>
              <Textarea
                ref={feedbackInputRef}
                rows={1}
                wrap="soft"
                value={feedback}
                maxLength={MAX_PERMISSION_FEEDBACK_CHARS}
                aria-label={intl.formatMessage({
                  id: "chat.permission.feedback.ariaLabel",
                })}
                placeholder={intl.formatMessage({
                  id: "chat.permission.feedback.placeholder",
                })}
                data-permission-feedback-option={feedbackOption.optionId}
                onFocus={() => {
                  feedbackInputFocusedRef.current = true;
                  setSelectedIndex(feedbackIndex);
                }}
                onBlur={() => {
                  feedbackInputFocusedRef.current = false;
                }}
                onChange={(event) => {
                  setFeedback(event.target.value);
                }}
                onCompositionStart={() => {
                  feedbackCompositionActiveRef.current = true;
                }}
                onCompositionEnd={() => {
                  feedbackCompositionActiveRef.current = false;
                }}
                onKeyDown={handleFeedbackKeyDown}
                className={cn(
                  // Bugfix: 拒绝反馈自动换行，但限制为 5 行并在输入框内滚动，避免窄屏遮住权限选项和确认按钮。
                  "h-auto !min-h-5 max-h-[5lh] min-w-0 max-w-full overflow-y-auto rounded-none border-transparent bg-transparent !px-0 !py-0 font-medium shadow-none hover:border-transparent focus-visible:border-transparent focus-visible:bg-transparent focus-visible:ring-0",
                  resolveMobileInputTextSizeClassName({ avoidIosInputFocusZoom }),
                )}
              />
            </div>
          ) : null}
        </div>

        {responseError ? (
          <p role="alert" className="shrink-0 text-ui-base text-destructive">
            {responseError}
          </p>
        ) : null}
        <div className="flex shrink-0 items-center justify-between gap-2 px-1">
          <p className="flex gap-2 text-ui-base items-center text-foreground-subtle">
            <Info className="text-foreground size-4 shrink-0" />
            {intl.formatMessage({ id: "chat.permission.keyboardHint" })}
          </p>
          {holdOption && requiresHold(holdOption) && !responding ? (
            <HoldToAllow
              key={request.requestId + ":" + holdOption.optionId}
              onConfirm={() => respondWithOption(holdOption, true)}
            />
          ) : (
            <Button
              type="button"
              aria-label={intl.formatMessage({ id: "common.confirm" })}
              size="lg"
              onClick={confirmSelection}
              disabled={
                responding ||
                (isFeedbackSelected
                  ? !feedback.trim()
                  : orderedOptions[selectedIndex] === undefined)
              }
              className="bg-brand text-foreground-inverse hover:bg-brand/80"
            >
              {intl.formatMessage({ id: "common.confirm" })}
            </Button>
          )}
        </div>
      </div>
    </AIToolApproval>
  );
}
