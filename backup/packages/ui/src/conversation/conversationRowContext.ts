import { createContext } from "react";
// 行渲染上下文（ai-elements / ToolCallBlocks 回接所需的宿主注入面）。
// 注入模式对齐 PermissionDialog（store 耦合剥离）：展示组件不自取 store，
// theme / codePreviewSettings 在宿主（SessionPane）处取，向下走稳定 props。
import type { CodePreviewSettings } from "@/lib/codePreviewSettings.js";
import type { CodeViewerSource } from "@/lib/codeViewer.js";
import type { AssistantPreviewCardsAutoOpenRequest } from "@/lib/assistantPreviewCards.js";
import type { OpenAutomationsMain } from "@/lib/taskNavigationHistory.js";
import type { MessageFileLinkTarget } from "@/components/ai-elements/message.js";

import type { Theme } from "@/useTheme.js";
import type { ModelSelectionView } from "@ling/services";

import type {
  ConversationAttachmentReadParams,
  ConversationTransport,
} from "@/transport/transport.js";
import type {
  OpenPlanDetailSideTabRequest,
  OpenSubagentSideTabRequest,
} from "@/lib/workspaceSidePane.js";
import type {
  CommandAck,
  ConversationRowTarget,
  TurnHeaderRow,
  V4ConversationFileChangesResult,
  V4ConversationFileRewindPreviewResult,
} from "@ling/shared/ling-protocol-v4";

export type ConversationFileChangesState = Exclude<
  NonNullable<TurnHeaderRow["fileChanges"]>["state"],
  undefined
>;

export interface ConversationRowRenderContext {
  logEpoch?: string;
  workspacePath: string;
  /** 当前 workspace Host 的用户 Home，用于解析 Assistant 输出中的 ~/ 路径。 */
  workspaceHomePath?: string;
  workspaceIdentity?: string;
  workspaceRemoteSessionId?: string;
  /** SessionPane 从目标 Host 读取的同一份模型选择 View。 */
  modelSelectionView?: ModelSelectionView | null;
  theme: Theme;
  /** 需保持引用稳定（MessageResponse/ToolCallBlock 的 memo 依赖）。 */
  codePreviewSettings: CodePreviewSettings;
  /** 当前 pane 绑定的父 session；subagent 右侧 tab 用它做父任务分组。 */
  sessionId?: string | null;
  /** 当前下钻树的顶层 session；详情 tab 跨嵌套层级按该 id 分组。 */
  rootSessionId?: string | null;
  /** @deprecated 旧内联下钻标记；新的子会话统一打开侧栏详情。 */
  inSubagentDrilldown?: boolean;
  /** 手机 /remote 紧凑模式：隐藏外部 App 打开下拉，只保留应用内预览。 */
  compactForRemoteControl?: boolean;
  /** 当前 session 正在 compact 或 goal verify；专用状态 UI 独占进度反馈。 */
  chatLoadingBlockedByActiveWork?: boolean;
  /** 当前 session 正在等待权限确认或 AskUserQuestion 回答，隐藏底部 ChatLoading。 */
  chatLoadingBlockedByInteraction?: boolean;
  /** 常规设置：是否在对话消息流中渲染 reasoning / thought 行。 */
  messageStreamShowReasoning?: boolean;
  /** 当前 assistant 轮次的第一条 reasoning row；关闭完整思考时仍需展示。 */
  messageStreamFirstReasoningRowId?: number;
  /** 常规设置：是否在对话消息流中渲染 Todo 工具卡片。 */
  messageStreamShowTodos?: boolean;
  /**
   * Tier 1 fork 跳转：把当前 pane 切到目标会话（forkNotice → 父会话，复用 onSessionCreated
   * 原地切换）。rowId 预留 Tier 2 精确滚动——当前 forkNotice.parentRowId 恒为 0 占位、暂忽略。
   * 需保持引用稳定（rowContext 的 memo 依赖）。
   */
  onNavigateToRow?: (sessionId: string, rowId: number) => void;
  /** Assistant Preview Cards：Website 卡片预览入口，由 app shell 注入 side pane 行为。 */
  onOpenBrowserUrl?: (url: string) => void;
  onOpenAutomationsMain?: OpenAutomationsMain;
  /** Assistant Preview Cards：Markdown/文件卡片预览入口，由 app shell 注入 code viewer 行为。 */
  onOpenCodeViewer?: (source: CodeViewerSource) => void;
  /** Desktop 完成态 PPTX：由 shell 原子创建多个右侧 Preview Tab。 */
  onAutoOpenAssistantPptx?: (request: AssistantPreviewCardsAutoOpenRequest) => void;
  /** 当前 renderer 观察到 running → completedSuccess 后，锁定到具体 turn。 */
  assistantPreviewPptxAutoOpenTarget?: { turnId: string; key: string } | null;
  /** Assistant markdown 本地文件链接入口：由 shell 统一 stat 后分流到预览或文件树。 */
  onOpenFileLink?: (target: MessageFileLinkTarget) => void;
  onOpenSubagentSession?: (request: OpenSubagentSideTabRequest) => void;
  onOpenPlanDetail?: (request: OpenPlanDetailSideTabRequest) => void;
  /** 插件 UI：内联卡片请求在侧栏打开；RowView 补 parentSessionId 与 workspace 字段。 */

  /**
   * 取消一项后台工作（`cancelBackgroundWork{workId}`），由宿主绑定 dispatchCommand + sessionId。
   *
   * 轮尾 run 卡用它做「Stop run」：run 的
   * `runId ≡ workId`，与详情侧板 / 任务列表同一条取消路径。通知行已是终态、不需要
   * 取消入口，所以该能力在 context 上缺席；run 卡是第一个在 running 态就渲染停止按钮的
   * 转写行，故新增此可选字段。宿主（SessionPane）在只读会话下不注入即整卡无取消。
   */
  onCancelBackgroundWork?: (workId: string) => void;
  /** 会话当前模型（「配置」弹层首项「会话模型」的名字）；读不到即缺席，首项只写「会话模型」。 */

  /**
   * 工具卡上的子代理药丸 → 该子代理的 transcript tab：与详情页子代理行同一条打开路径，宿主补齐 workspace 身份。
   */

  /**
   * 工具卡上的脚本药丸 → 该 run 的脚本 transcript tab：
   * 与详情页脊线上的脚本行同一条打开路径，宿主补齐 workspace 身份。
   */

  fetchFileChanges?: (
    target: ConversationRowTarget,
    options: ConversationFileChangesRequestOptions,
  ) => Promise<V4ConversationFileChangesResult>;
  previewFileRewind?: (
    target: ConversationRowTarget,
  ) => Promise<V4ConversationFileRewindPreviewResult>;
  applyFileRewind?: (target: ConversationRowTarget) => Promise<CommandAck>;
  /**
   * 文件撤销被 session 锁住（availability.rewindFiles 拒绝），且锁一解除就能撤销。锁住时 pane
   * 不下发上面两个回调；只读 pane、运行时未就绪时为 false，禁用按钮不显示锁定提示。
   */
  fileRewindLocked?: boolean;
  /** 已发送 image/video 预览；由 pane 绑定的 workspace transport 注入。 */
  readAttachment?: (
    params: ConversationAttachmentReadParams,
  ) => ReturnType<ConversationTransport["attachmentRead"]>;
  readAttachmentRange?: (
    params: Parameters<ConversationTransport["attachmentReadRange"]>[0],
  ) => ReturnType<ConversationTransport["attachmentReadRange"]>;
}

export interface ConversationFileChangesRequestOptions {
  /**
   * 运行中 turn 的结果仍会随 projection revision 增长，只能复用进行中的请求；
   * 终态 turn 才允许在虚拟行复挂载后继续复用成功结果。
   */
  cachePolicy: "in-flight" | "terminal";
  /** rewind 会在同一 logEpoch 内切换 active/reverted，终态缓存必须按该语义状态隔离。 */
  fileChangesState?: ConversationFileChangesState;
}

export type ConversationReasoningVisibility = Pick<
  ConversationRowRenderContext,
  "messageStreamShowReasoning" | "messageStreamFirstReasoningRowId"
>;

export function isConversationReasoningRowVisible(
  rowId: number,
  visibility: ConversationReasoningVisibility,
): boolean {
  return (
    visibility.messageStreamShowReasoning === true ||
    visibility.messageStreamFirstReasoningRowId === rowId
  );
}

// Context 独立于组件热更新边界，避免提供方和已挂载工具消费方持有不同实例，
// 将整条工具摘要误渲染到统计组头的图标槽。
export const SummaryIconOnlyContext = createContext(false);
export const SummaryPreviewContext = createContext(false);
export const SummaryGroupBoundaryContext = createContext<{
  taskRunning: boolean;
  tailRowId?: number;
  reasoningActive?: boolean;
}>({ taskRunning: false });
