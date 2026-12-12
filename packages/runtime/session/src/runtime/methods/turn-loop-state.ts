import type { ToolSearchDelivery } from "@ling/contracts";
import type { MessageId, Model, SessionEvent, TraceContext, TraceId, TurnId } from "../deps.js";
import type { ActiveTurnSteeringState } from "../types.js";
import type { DrainedPendingInputDiagnostics } from "../types.js";
import type { RuntimeMessageEntry } from "../../agent/message-history.js";

export type CompactAttemptOutcome = "skipped" | "compacted" | "failed";

export interface TurnRequestState {
  /** 本次请求候选，只有提交有效 assistant 时才成为历史事实。 */
  toolSearchDelivery?: ToolSearchDelivery;
  entries: readonly RuntimeMessageEntry[];
  outputTokenContinuationCount: number;
}

export interface RegularTurnLoopState {
  desktopInputStart?: number;
  activeTurn?: ActiveTurnSteeringState;
  anomalyWarningsInjected: number;
  /** 本轮是否已消费来源为 subagent 的后台结果通知。 */
  backgroundSubagentResultConsumed: boolean;
  currentUserMessageId: MessageId;
  drainedSteerForNextRequest?: DrainedPendingInputDiagnostics;
  events: SessionEvent[];
  input: string;
  inputId?: string;
  modelResponse: string;
  /** 本轮固定使用的可调用模型；配置变化只影响以后创建的 Loop。 */
  model: Model;
  /** execution 表示当前 Active Model 不能被同 loop 的 guide 改写。 */
  modelSelectionScope?: "execution";
  modelStepCount: number;
  /** 当前 query 已成功写入 provider 可见持久历史的 assistant/compact 产物数量。 */
  historyRoundCount: number;
  /** 工具批次结算时本轮已被停止；决定中断标记用工具阶段的文字。 */
  interruptedDuringToolBatch?: boolean;
  repeatedToolCallSignature?: string;
  repeatedToolCallStreakCount: number;
  /** 最终成功 product turn 的 raw transcript 起点；只有确认不再 continue 时才赋值。 */
  stableProductStartMessageId?: MessageId;
  /** 最终成功 assistant boundary；与 stableProductStartMessageId 成对出现。 */
  stableBoundaryAssistantMessageId?: MessageId;
  tokenCount: number;
  toolCallCount: number;
  /** 当前 Turn 的 provider-local history；Turn 结束后直接释放。 */
  turnRequestState: TurnRequestState;
  /** 当前 turn 不向 provider 暴露的工具名；registry 仍保留，供执行边界做纵深校验。 */
  pluginDiscoveryUi?: boolean;
  toolDisallowlist?: readonly string[];
  traceId: TraceId;
  turnAbortSignal: AbortSignal;
  turnId: TurnId;
  turnTraceContext: TraceContext;
  userMessageId: MessageId;
}

export function recordModelHistoryRound(state: RegularTurnLoopState): void {
  // toolCallCount 会把并行工具按数量展开，无法表达模型真正写入历史的轮次。
  // 调用点沿用既有 modelStepCount 的提交边界，额外累计历史轮次而不改变 loop 控制语义。
  state.historyRoundCount += 1;
}
