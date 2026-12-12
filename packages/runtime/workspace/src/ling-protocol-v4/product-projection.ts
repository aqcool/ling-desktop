import type { SessionEvent } from "@ling/contracts";
import type {
  ConversationDelta,
  ConversationRowTarget,
  ConversationSnapshot,
} from "@ling/shared/ling-protocol-v4";
import { type ConversationNormalizationDiagnostic } from "./event-normalizer.js";
import { ProjectionState } from "./product-state.js";
import {
  getSnapshot,
  setRuntimeInitialization,
  setPendingCommands,
  getDroppedContentStreamEventCount,
  getNormalizationDiagnostics,
  establishedStreamingAppend,
  seedConfig,
  seedSharedContextImport,
  seedUsage,
  seedSubagents,
} from "./product-seed.js";
import {
  type SessionConfigSeed,
  type SessionUsageSeed,
  type SessionSubagentsSeed,
  type ConversationEditTarget,
  type ConversationRowTargetAction,
  type ConversationRowTargetResolution,
  type StableForkCandidateResolution,
} from "./product-shared.js";
import {
  getMessageIdForRow,
  getEntityIdForRow,
  resolveEditTarget,
  resolveEditTargetByEntityId,
  resolveRowActionTarget,
  getMessageIdsForTurnRow,
  isLatestAssistantSegmentRow,
  resolveStableForkCandidate,
  isLatestRetryAssistantRow,
  isLatestEditableUserRow,
  getTurnIdForRow,
  getTurnRewindAnchor,
} from "./product-targets.js";
import {
  applyEvent,
  beginHydrationReplay,
  applyHydrationEvent,
  completeHydrationReplay,
  applyEventAtomically,
} from "./product-transaction.js";

export {
  type SessionConfigSeed,
  type SessionUsageSeed,
  type SessionSubagentsSeed,
  type StableForkCandidate,
  type StableForkCandidateResolution,
  type ConversationEditTarget,
  type ConversationRowTargetAction,
  type ConversationRowTargetResolution,
  TransactionalMap,
} from "./product-shared.js";
export class ProductProjection {
  private readonly state: ProjectionState;
  constructor(sessionId: string, logEpoch: string) {
    this.state = new ProjectionState(sessionId, logEpoch);
  }

  getSnapshot(): ConversationSnapshot {
    return getSnapshot(this.state);
  }

  /** 生命周期状态独立于 run phase；更新必须推进水位，避免旧 base 漏掉门禁。 */
  setRuntimeInitialization(
    state: NonNullable<ConversationSnapshot["runtimeInitialization"]>,
    minimumSeq = this.state.snapshot.seq + 1,
    minimumRevision = this.state.snapshot.revision + 1,
  ): void {
    return setRuntimeInitialization(this.state, state, minimumSeq, minimumRevision);
  }

  /** 原 admission owner 的当前事实；不改变 CAS revision，也不作为冷启动恢复队列。 */
  setPendingCommands(
    pendingCommands: ConversationSnapshot["pendingCommands"],
    minimumSeq = 0,
  ): ConversationDelta[] {
    return setPendingCommands(this.state, pendingCommands, minimumSeq);
  }

  /** assistant 守恒：被拒收的正文流事件数（>0 = 投影可能缺段，需重 hydration）。 */
  getDroppedContentStreamEventCount(): number {
    return getDroppedContentStreamEventCount(this.state);
  }

  getNormalizationDiagnostics(): readonly ConversationNormalizationDiagnostic[] {
    return getNormalizationDiagnostics(this.state);
  }

  /**
   * 是否为对已打开流式行的追加：是则返回用于估算增量的追加文本（文件工具节流期间为空串），否则返回
   * null。有两个使用方：publisher 的有界增量估算（null 时走候选快照精确校验），以及
   * applyEventInternal 的 actions 物化准入（docs/v4-refactor/02-projection.md「命令 actions 的物化
   * 时机」）。放宽这里的判定时，必须同时满足后者的约束。
   */
  establishedStreamingAppend(event: SessionEvent): string | null {
    return establishedStreamingAppend(this.state, event);
  }

  /**
   * config 种子注入。
   *
   * 初始快照 config 曾写死空 provider/model +
   * mode="build"，而 ModelSelected 只在 switchModelConfig 后补发、SessionCreated 刻意
   * 不产 delta——runtime 真值（启动默认模型/项目持久化 mode/历史会话上次选型）从头到尾
   * 进不了投影。后果：① 新会话模型选择器显示空；② 项目持久化 mode=yolo 时 UI 显示
   * build，点 yolo 命中 handler 同值 no-op（判的是 runtime 真值），UI 永远无法收敛——
   * 打破了「revision 不变 ⇔ 无状态变化」的 CAS 不变量。
   *
   * 为什么这么修：种子直改 snapshot.config，不产 delta、不递增 revision/seq——
   * draft「无可见 delta」裁决不被破坏；事件触碰过的区块跳过（重放序
   * 在种子之后时日志值优先）。幂等：可在 ensurePublisher / hydration 后重复调用。
   */
  seedConfig(seed: SessionConfigSeed): void {
    return seedConfig(this.state, seed);
  }

  /**
   * 导入分享上下文的来源只读种子。
   *
   * shared_context 是 provider-only message，不应物化为用户气泡；来源标记通过
   * snapshot additive 字段下发，供 Desktop 在打开新会话后显示持久提示。该字段
   * 不属于 conversation rows，也不递增 revision/seq，避免伪造一轮对话。
   */
  seedSharedContextImport(
    source: ConversationSnapshot["sharedContextImport"] | null | undefined,
  ): void {
    return seedSharedContextImport(this.state, source);
  }

  seedUsage(seed: SessionUsageSeed): void {
    return seedUsage(this.state, seed);
  }

  /** 完整 journal 摘要只补缺失／更新水位，不覆盖较新的 live 事实。 */

  /**
   * 冷恢复的 subagent store 校验种子。transcript 可以恢复可见 row，但只有 session
   * store 能证明 child 已持久化为 subagent_child；因此在 candidate publisher 发布前
   * 用该种子整体替换 manifest，旧版本遗留的幽灵 child 不得进入 UI 权威态。
   */
  seedSubagents(seed: SessionSubagentsSeed): void {
    return seedSubagents(this.state, seed);
  }

  /**
   * rowId → 权威 messageId。桥接层执行 forkAssistant/editUserQuery 时把命令载荷的
   * 内部 rowId 翻译成 core 需要的 messageId。未知 rowId（非 assistant/user 行、
   * 或迟到）返回 null，桥接层据此回 rejected。
   */
  getMessageIdForRow(rowId: number): string | null {
    return getMessageIdForRow(this.state, rowId);
  }

  getEntityIdForRow(rowId: number): string | null {
    return getEntityIdForRow(this.state, rowId);
  }

  resolveEditTarget(rowId: number): ConversationEditTarget | null {
    return resolveEditTarget(this.state, rowId);
  }

  resolveEditTargetByEntityId(entityId: string): ConversationEditTarget | null {
    return resolveEditTargetByEntityId(this.state, entityId);
  }

  /**
   * V3 行动作的唯一解析器。展示 rowId 与稳定 entityId 必须同时命中当前 projection；
   * action 可用性直接读取同一次 materialization 生成的 row.actions，handler/preview
   * 不得再各自按位置、phase 或文本重算。
   */
  resolveRowActionTarget(
    target: ConversationRowTarget,
    action: ConversationRowTargetAction,
  ): ConversationRowTargetResolution {
    return resolveRowActionTarget(this.state, target, action);
  }

  /**
   * 文件摘要撤销以 turn rowId 为入口，服务端解析同一 product turn 内所有
   * messageId，覆盖多段 assistant / 多个 checkpoint；UI 不暴露内部 messageId。
   */
  getMessageIdsForTurnRow(rowId: number): string[] {
    return getMessageIdsForTurnRow(this.state, rowId);
  }

  /**
   * core 侧强校验：
   * rowId 是否为其所属 productTurn 的最后一段 assistantText。UI（平铺后）已只在
   * 最后段暴露 fork 入口，这里是防御闸——直接命令面/旧客户端不得 fork 中间段。
   */
  isLatestAssistantSegmentRow(rowId: number): boolean {
    return isLatestAssistantSegmentRow(this.state, rowId);
  }

  /**
   * running fork 的同步投影闸门：这里只解析 row/product-turn 与 message 边界；完整
   * orderedMessageIds 由 host 再用 session store 权威顺序补齐并持久化 anchor。
   */
  resolveStableForkCandidate(rowId: number): StableForkCandidateResolution {
    return resolveStableForkCandidate(this.state, rowId);
  }

  /** latestAssistantRetryOnly：retry 只能指向全时间线最新且有 realUser cause 的 assistantText。 */
  isLatestRetryAssistantRow(rowId: number): boolean {
    return isLatestRetryAssistantRow(this.state, rowId);
  }

  /** latestQueryEditOnly：只有当前投影里的最后一条 realUser userInput row 可 edit。 */
  isLatestEditableUserRow(rowId: number): boolean {
    return isLatestEditableUserRow(this.state, rowId);
  }

  /** rowId → product turnId（命令层 running edit 在无 assistant anchor 时回查 store 用）。 */
  getTurnIdForRow(rowId: number): string | null {
    return getTurnIdForRow(this.state, rowId);
  }

  /** 应用一个权威事件，返回该事件产生的 delta 序列（可能为空）。 */
  applyEvent(event: SessionEvent): ConversationDelta[] {
    return applyEvent(this.state, event);
  }

  /**
   * 冷恢复批量路径只允许在尚未发布的候选 projection 上使用。begin 后 rows.window
   * 原地推进，避免每个事件复制增长数组；publisher 在完整校验通过前不会 adopt 候选。
   */
  beginHydrationReplay(): void {
    return beginHydrationReplay(this.state);
  }

  applyHydrationEvent(event: SessionEvent): ConversationDelta[] {
    return applyHydrationEvent(this.state, event);
  }

  /**
   * 把批量期间延迟的 command actions 收敛到当前快照。actions 是同一 reducer 的派生
   * materialization，不单独递增 revision；触发它变化的结构/guard 事件已经记账。
   */
  completeHydrationReplay(): ConversationDelta[] {
    return completeHydrationReplay(this.state);
  }

  /**
   * 在独立候选投影上归约事件，校验通过后才原子提交。
   *
   * projection 超过 logical frame assembly 上限时，如果先修改当前实例再等
   * wire encoder 报错，权威内存态会永久停在“无法发 snapshot”的状态。拒绝、accept 抛错或
   * 归约抛错时，当前实例的所有状态（含与候选共享的大侧表）都不变，客户端仍可从最后一个
   * 可传输 snapshot 恢复。
   *
   * `accept` 同时拿到这条事件**实际产出**的 delta：有些事件类别可以只按 delta 的字节数给出
   * 一个可靠上界，不必把整份候选快照再序列化一遍（publisher 的 ingest 快路径）。传的是实际
   * 产出而不是预演，正是因为预演算不准——投影在 reducer 之上还叠了 subagent 镜像与命令
   * actions 的 materialization，少算一条就把 16MiB 闸门算松了。
   *
   * 按行/轮增长的八张侧表及三张完整活动索引不再复制，由候选与当前实例共享，在共享实例上开事务
   * （TransactionalMap）：拒绝、accept 抛错或归约抛错时回滚，接受时提交，逐张处理见
   * settleTransactions。效果与复制相同：拒绝后当前实例的这些表内容与迭代顺序都不变。其余字段照旧
   * 复制，其中 hook 调用、subagent、compact/goal 标记与诊断数组也随历史增长，但通常很小。
   *
   * 约束：accept 只能读传入的 snapshot 与 deltas，不能调用本投影的查询方法（findRow、
   * resolveRowActionTarget 等）。accept 执行时共享大侧表已带上候选的写入，当前实例的 snapshot 却仍是
   * 旧的，二者不一致。accept 若读投影，判断依据就是新旧混合的状态，不论最终返回 true 还是 false
   * 都可能判错。
   */
  applyEventAtomically(
    event: SessionEvent,
    accept: (snapshot: ConversationSnapshot, deltas: readonly ConversationDelta[]) => boolean,
  ): ConversationDelta[] | null {
    return applyEventAtomically(this.state, event, accept);
  }

  /**
   * 任意 rowId → 其所属 turn 的 rewind 锚点 messageId。新 live/cold user row 都应
   * 直接携持久 user messageId；同 turn assistant 只保留为旧事件兼容 fallback。
   * `canEdit` 不允许依赖该 fallback，必须由 user row 自身的 exact target 驱动。
   */
  getTurnRewindAnchor(rowId: number): string | null {
    return getTurnRewindAnchor(this.state, rowId);
  }
}
