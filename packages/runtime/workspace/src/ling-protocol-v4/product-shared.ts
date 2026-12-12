import type {
  HookRunLifecyclePayload,
  ModelNetworkStatusPayload,
  ModelSelectedPayload,
  SessionEvent,
  StreamRecoveryStartedPayload,
  ToolResultDisplayPayload,
  TurnInputIntentMetadata,
} from "@ling/contracts";
import type {
  ConversationRow,
  HookInvocationRow,
  RowActions,
  RunningSubagentSummary,
  SessionUsageState,
  SubagentProjectionState,
  ToolCallDisplay,
  UserInputQuestionPayload,
} from "@ling/shared/ling-protocol-v4";
import { type CanonicalUserIntentFact } from "./event-normalizer.js";

export type HookInvocationRowContent = Omit<
  HookInvocationRow,
  | "actions"
  | "createdAt"
  | "createdAtSeq"
  | "entityId"
  | "productTurnId"
  | "rowId"
  | "turnId"
  | "visibility"
>;

export interface PendingSessionHookInvocation {
  firstEvent: SessionEvent;
  content: HookInvocationRowContent;
}

export const HOOK_SCRIPT_RUNNERS = new Set([
  "bash",
  "bun",
  "deno",
  "node",
  "node.exe",
  "powershell",
  "pwsh",
  "python",
  "python3",
  "ruby",
  "sh",
  "zsh",
]);

export const USER_PROMPT_HOOK_BLOCK_ERROR_TYPE = "hooks_prompt_block";

export function unquoteHookDisplayToken(token: string): string {
  if (token.startsWith('"') && token.endsWith('"')) {
    try {
      return JSON.parse(token) as string;
    } catch {
      return token.slice(1, -1);
    }
  }
  if (token.startsWith("'") && token.endsWith("'")) return token.slice(1, -1);
  return token;
}

export function hookCommandLabel(commandDisplay: string): string | undefined {
  const tokens = commandDisplay.match(/"(?:\\.|[^"])*"|'[^']*'|\S+/gu) ?? [];
  const executableToken = tokens[0];
  if (!executableToken) return undefined;
  const executable = unquoteHookDisplayToken(executableToken).split(/[\\/]/u).at(-1);
  if (!executable) return undefined;
  const scriptToken = tokens[1];
  if (!HOOK_SCRIPT_RUNNERS.has(executable.toLowerCase()) || !scriptToken) return executable;
  const script = unquoteHookDisplayToken(scriptToken);
  if (!script || script.startsWith("-")) return executable;
  const scriptName = script.split(/[\\/]/u).at(-1);
  return scriptName ? `${executable} · ${scriptName}` : executable;
}

export function hookExecutionDisplayName(
  descriptor: NonNullable<HookRunLifecyclePayload["descriptor"]>,
  hookIndex: number,
): string {
  const executable = hookCommandLabel(descriptor.commandDisplay);
  return (
    descriptor.statusMessage?.trim() ||
    (descriptor.pluginName && executable
      ? `${descriptor.pluginName} · ${executable}`
      : descriptor.pluginName || executable) ||
    `Hook #${hookIndex + 1}`
  );
}

/**
 * config 种子：投影初始化/冷恢复后从 runtime 真值注入的初值。
 * 与事件写入路径（ModelSelected / SessionModeChanged）的关系：种子只填「事件尚未
 * 触碰」的字段——日志重放值永远优先（"最终值以日志为准"）。
 */
export interface SessionConfigSeed {
  permissionGrant?: { interactionId: string };
  planEnabled?: boolean;
  modelSelection?: ModelSelectedPayload["modelSelection"];
  provider?: string;
  model?: string;
  thought?: string;
  thoughtLevels?: readonly string[];
  mode?: string;
}

export interface SessionUsageSeed {
  contextWindow: Omit<NonNullable<SessionUsageState["contextWindow"]>, "maxTokens"> & {
    maxTokens: number | null;
  };
  cumulative?: Partial<SessionUsageState["cumulative"]>;
}

export interface ContextWindowProjectionState {
  maxTokens: number | null;
  touchedByEvent: boolean;
  usedTokens: number;
}

export interface SessionSubagentsSeed {
  parentMessageIdsByChildId?: Readonly<Record<string, readonly string[]>>;
  revision: number;
  childSessionIds: string[];
  running: RunningSubagentSummary[];
  ended?: NonNullable<SubagentProjectionState["ended"]>;
}

export const SUBAGENT_ENDED_PREVIEW_LIMIT = 100;

export const SUBAGENT_SUMMARY_PREVIEW_CHARS = 4096;

export const SUBAGENT_TITLE_PREVIEW_CHARS = 256;

export const SUBAGENT_TYPE_PREVIEW_CHARS = 128;

// 结束结果是展示预览，不是历史目录；旧会话全量长结果曾撑爆 16 MiB 逻辑帧。
// live 和 cold seed 共用容量边界，完整结果仍保存在 child session 中。
export function boundEndedSubagentPreviews(
  items: NonNullable<SubagentProjectionState["ended"]>,
): NonNullable<SubagentProjectionState["ended"]> {
  return items
    .sort(
      (left, right) =>
        (right.endedAt ?? 0) - (left.endedAt ?? 0) ||
        right.childSessionId.localeCompare(left.childSessionId),
    )
    .slice(0, SUBAGENT_ENDED_PREVIEW_LIMIT)
    .map((item) => ({
      ...item,
      title: item.title.slice(0, SUBAGENT_TITLE_PREVIEW_CHARS),
      subagentType: item.subagentType.slice(0, SUBAGENT_TYPE_PREVIEW_CHARS),
      ...(item.summary === undefined
        ? {}
        : { summary: item.summary.slice(0, SUBAGENT_SUMMARY_PREVIEW_CHARS) }),
    }));
}

export interface StableForkCandidate {
  productTurnId: string;
  transcriptTurnId: string;
  startMessageId: string | null;
  boundaryMessageId: string;
}

export function cloneSparseModelSelection(
  selection: ModelSelectedPayload["modelSelection"],
): ModelSelectedPayload["modelSelection"] {
  return {
    providerId: selection.providerId,
    modelId: selection.modelId,
    ...(selection.options ? { options: { ...selection.options } } : {}),
  };
}

export function sameSparseModelSelection(
  left: ModelSelectedPayload["modelSelection"] | undefined,
  right: ModelSelectedPayload["modelSelection"] | undefined,
): boolean {
  if (!left || !right) return left === right;
  return (
    left.providerId === right.providerId &&
    left.modelId === right.modelId &&
    left.options?.reasoningLevel === right.options?.reasoningLevel &&
    left.options?.serviceTier === right.options?.serviceTier
  );
}

export type StableForkCandidateResolution =
  | { ok: true; candidate: StableForkCandidate }
  | {
      ok: false;
      reasonCode:
        | "guard.forkAssistantOnly"
        | "guard.forkTargetNotStable"
        | "guard.forkTargetAmbiguous"
        | "guard.compactOperationLock";
    };

export interface ConversationEditTarget {
  entityId: string;
  productTurnId: string;
  transcriptMessageId: string;
  coveredByStableCompact: boolean;
  intent: {
    inputOrigin?: "desktop" | "mobile";
    genUiContext?: import("@ling/contracts").TurnInputIntentMetadata["genUiContext"];
    conversationQuotes?: import("@ling/contracts").TurnInputIntentMetadata["conversationQuotes"];
    botGroupSource?: CanonicalUserIntentFact["botGroupSource"];
    kind: "sendText" | "sendGoalCommand";
    text: string;
    sourceCommandId?: string;
    clientId?: string;
    attachments?: CanonicalUserIntentFact["attachments"];
    queueItemId?: string;
    admissionSeq?: number;
    admittedAt?: number;
    requestedDelivery?: "auto" | "startNow" | "queue" | "guide";
    admittedDelivery?: "startNow" | "queue" | "guide";
    fallbackReasonCode?: string;
    modelSelection?: TurnInputIntentMetadata["modelSelection"];
    mode?: TurnInputIntentMetadata["mode"];
    planEnabled?: boolean;
    provenance?: CanonicalUserIntentFact["provenance"];
  };
}

export type ConversationRowTargetAction =
  | "forkAssistant"
  | "editUserQuery"
  | "retryTurn"
  | "applyFileRewind"
  | "fileChanges"
  | "fileRewindPreview"
  | "setAssistantFeedback"
  | "setHighspeedMetrics";

export type ConversationRowTargetResolution =
  | {
      ok: true;
      action: ConversationRowTargetAction;
      row: ConversationRow;
      editTarget?: ConversationEditTarget;
      messageId?: string;
      messageIds?: string[];
    }
  | {
      ok: false;
      status: "stale" | "rejected";
      reasonCode: "proto.staleTarget" | "guard.actionUnavailable";
    };

// 旧事件没有 retryable 字段；保持历史 UI 的可重试语义，但新事件必须尊重显式 false。
export const LEGACY_TURN_ERROR_RECOVERABLE_FALLBACK = true;

export function modelRetryReasonCode(
  reason: Extract<ModelNetworkStatusPayload, { type: "model_retry_scheduled" }>["reason"],
): string {
  switch (reason) {
    case "rate_limited":
      return "fault.provider.rateLimited";
    // off-peak 排队（429/3105）语义上就是"上游让我们等"，UI 归入限流可恢复形态。
    case "offpeak_queued":
      return "fault.provider.rateLimited";
    case "provider_overloaded":
    case "server_error":
      return "fault.provider.serverError";
    case "timeout":
      return "fault.network.timeout";
    case "stream_idle_timeout":
      return "fault.network.sseStalled";
    case "stale_connection":
      return "fault.network.sseDisconnected";
    case "network_error":
      return "fault.network.unreachable";
    case "auth_refresh":
    case "reasoning_signature_repair":
      return "fault.provider.requestFailed";
  }
}

export function streamRecoveryReasonCode(
  failureKind: StreamRecoveryStartedPayload["failureKind"],
): string {
  switch (failureKind) {
    case "provider_timeout":
      return "fault.network.timeout";
    case "provider_network_error":
      return "fault.network.unreachable";
    case "provider_stream_error":
      return "fault.network.sseDisconnected";
    case "provider_turn_failed":
    case "unknown":
      return "fault.provider.requestFailed";
  }
}

export function positiveInteger(value: number, fallback: number): number {
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
}

export function nonNegativeInteger(value: number, fallback: number): number {
  return Number.isFinite(value) && value >= 0 ? Math.floor(value) : fallback;
}

export interface FileToolInputPreviewState {
  lastPublishedAt: number | null;
  pendingAppend: string;
}

export interface HighspeedToolInterval {
  startedAt: number;
  endedAt?: number;
}

export type TurnModelBaseline =
  | { kind: "silentInitial" }
  | { kind: "sourceLess" }
  | { kind: "known"; provider: string; model: string; thought: string };

// 以下声明必须在 ProductProjection 之前：类字段初始值与方法会用到它们，放在类之后时一旦模块
// 求值期就实例化（例如循环 import），会在声明前访问而抛 ReferenceError。
export type RowActionEntry = readonly [key: keyof RowActions, value: RowActions[keyof RowActions]];

/** 一个 action 开启时写入的键值（按写入顺序）；关闭时这些键全部删除。 */
export type RowActionGroup = readonly RowActionEntry[];

/** 一种行的全部 action 分组，与 nextRowActions 的开关参数按位置对应。 */
export type RowActionGroups = readonly [RowActionGroup] | readonly [RowActionGroup, RowActionGroup];

// 每种行的 action 只在这里定义：快速判等和慢路径写入读同一份分组，两者不会不一致。分组与组内键的
// 顺序就是写入顺序，决定 actions 的 JSON 键序，调整顺序会改变线上输出。
export const TURN_HEADER_ACTION_GROUPS: RowActionGroups = [[["canRewindFiles", true]]];

export const USER_INPUT_ACTION_GROUPS: RowActionGroups = [
  [
    ["canEdit", true],
    ["editDisposition", "rewind"],
  ],
];

/** 开关顺序：canRetry、canFork。 */
export const ASSISTANT_TEXT_ACTION_GROUPS: RowActionGroups = [
  [["canRetry", true]],
  [["canFork", true]],
];

export const ROW_ACTIONS_UNCHANGED = Symbol("rowActionsUnchanged");

/**
 * 按分组开关算出一行的新 actions；不变时返回 ROW_ACTIONS_UNCHANGED。
 *
 * 先做快速判等，只在能证明结果不变时直接返回（不分配对象）：
 * - 原来没有 actions：所有分组都关闭（慢路径得到空对象，归一为 undefined）。
 * - 原来有 actions：至少一个分组开启（结果非空），开启分组的键已存在且值相同（赋同值不改变键序），
 *   关闭分组的键不存在（delete 不改变对象）。
 * 其余情况（例如要删掉一个键，或原对象带空值键）走慢路径：与原实现相同的展开、按组 set/delete、
 * 空对象归一与 JSON 比较。
 */
export function nextRowActions(
  actions: RowActions | undefined,
  groups: RowActionGroups,
  firstOn: boolean,
  secondOn = false,
): RowActions | undefined | typeof ROW_ACTIONS_UNCHANGED {
  // 只有一个分组时忽略 secondOn，避免多传的开关影响判等。
  const anyOn = firstOn || (groups.length > 1 && secondOn);
  if (actions === undefined) {
    if (!anyOn) return ROW_ACTIONS_UNCHANGED;
  } else if (anyOn && groupsAlreadyApplied(actions, groups, firstOn, secondOn)) {
    return ROW_ACTIONS_UNCHANGED;
  }
  const next: Record<string, unknown> = { ...actions };
  for (let index = 0; index < groups.length; index += 1) {
    const on = index === 0 ? firstOn : secondOn;
    for (const [key, value] of groups[index]!) {
      if (on) next[key] = value;
      else delete next[key];
    }
  }
  const result = Object.keys(next).length > 0 ? (next as RowActions) : undefined;
  return JSON.stringify(result) === JSON.stringify(actions) ? ROW_ACTIONS_UNCHANGED : result;
}

export function groupsAlreadyApplied(
  actions: RowActions,
  groups: RowActionGroups,
  firstOn: boolean,
  secondOn: boolean,
): boolean {
  for (let index = 0; index < groups.length; index += 1) {
    const on = index === 0 ? firstOn : secondOn;
    for (const [key, value] of groups[index]!) {
      if (
        on ? !Object.hasOwn(actions, key) || actions[key] !== value : Object.hasOwn(actions, key)
      ) {
        return false;
      }
    }
  }
  return true;
}

/**
 * 支持单层事务回滚的 Map，供 ProductProjection 的原子事件路径共享大侧表
 * （docs/v4-refactor/02-projection.md「原子事件事务」）。
 *
 * 性能问题根因：原子路径每个事件都把候选投影的全部侧表复制一份，按行建的几张表随历史线性增长，
 * 10800 行时每个工具事件约 1.7ms 花在复制上。改为候选与当前实例共享这些表，只在共享实例上记录
 * 写入前的状态：拒绝或抛错时撤销，接受时丢弃记录。
 *
 * 回滚必须连迭代顺序一起恢复：rowIdForMessageId 等按插入顺序取第一个匹配。新增键与改写已有键的值
 * 都不改变已有键的相对顺序，按记录撤销即可；删除事务开始前就存在的键（或 clear）会让它之后重新
 * 插入时排到末尾，所以第一次发生这种删除时，先还原出事务开始时的完整内容并保存，回滚时整表恢复。
 *
 * 只拦截 set / delete / clear。值对象不复制，与原来的浅复制相同：调用方只能整体替换值，不能原地
 * 修改值对象。
 */
export class TransactionalMap<K, V> extends Map<K, V> {
  /** 事务未开启时为 null；键 → 事务内第一次写入前是否存在及旧值。 */
  #firstWrites: Map<K, { existed: boolean; value: V | undefined }> | null = null;
  /** 第一次删除事务前已有的键时保存的事务开始状态；保存后不再逐键记录。 */
  #startState: Map<K, V> | null = null;

  constructor(entries?: Iterable<readonly [K, V]> | null) {
    // 不把 entries 交给 super：Map 构造函数会调用被覆盖的 set，而那时私有字段还没初始化。
    super();
    if (entries) for (const [key, value] of entries) super.set(key, value);
  }

  beginTransaction(): void {
    if (this.#firstWrites !== null) throw new Error("TransactionalMap: transaction already open");
    this.#firstWrites = new Map();
    this.#startState = null;
  }

  commitTransaction(): void {
    this.#firstWrites = null;
    this.#startState = null;
  }

  rollbackTransaction(): void {
    const firstWrites = this.#firstWrites;
    const startState = this.#startState;
    this.#firstWrites = null;
    this.#startState = null;
    if (startState !== null) {
      super.clear();
      for (const [key, value] of startState) super.set(key, value);
      return;
    }
    if (firstWrites === null) return;
    for (const [key, write] of firstWrites) {
      if (write.existed) super.set(key, write.value as V);
      else super.delete(key);
    }
  }

  override set(key: K, value: V): this {
    const firstWrites = this.#firstWrites;
    if (firstWrites !== null && this.#startState === null && !firstWrites.has(key)) {
      firstWrites.set(key, { existed: super.has(key), value: super.get(key) });
    }
    return super.set(key, value);
  }

  override delete(key: K): boolean {
    const firstWrites = this.#firstWrites;
    if (firstWrites !== null && this.#startState === null && super.has(key)) {
      // 本事务里新增的键删掉后不影响已有键的顺序，回滚时再删一次即可；其余是事务前就有的键。
      if (firstWrites.get(key)?.existed !== false) this.#saveStartState(firstWrites);
    }
    return super.delete(key);
  }

  override clear(): void {
    const firstWrites = this.#firstWrites;
    if (firstWrites !== null && this.#startState === null && super.size > 0) {
      this.#saveStartState(firstWrites);
    }
    super.clear();
  }

  #saveStartState(firstWrites: ReadonlyMap<K, { existed: boolean; value: V | undefined }>): void {
    // 到这里为止只发生过新增键和改写已有键，已有键的相对顺序没变；撤销这两类写入即得到开始状态。
    const start = new Map<K, V>(this);
    for (const [key, write] of firstWrites) {
      if (write.existed) start.set(key, write.value as V);
      else start.delete(key);
    }
    this.#startState = start;
  }
}

/**
 * 原子事件结束时逐张提交或回滚共享大侧表。
 *
 * 每张表单独 try：某张表回滚抛错时，其余表照常回滚，所有事务都会关闭（rollbackTransaction 先关事务
 * 再恢复内容），不会因残留事务让之后每个事件都报 "transaction already open"、投影从此不可用。抛错那张
 * 表的内容可能只恢复了一部分，所以处理完后统一抛出，由调用方按投影故障处理；归约或 accept 的原始错误
 * 一并放进去，便于排查。
 */
export function settleTransactions(
  transactions: readonly TransactionalMap<unknown, unknown>[],
  accepted: boolean,
  failure: { error: unknown } | null,
): void {
  const errors: unknown[] = [];
  for (const map of transactions) {
    try {
      if (accepted) map.commitTransaction();
      else map.rollbackTransaction();
    } catch (error) {
      errors.push(error);
    }
  }
  if (errors.length === 0) return;
  if (failure) errors.push(failure.error);
  throw new AggregateError(errors, "ProductProjection atomic event settle failed");
}

/**
 * 原子事务里共享一张大侧表：已是 TransactionalMap 时开启事务并共享同一实例。
 *
 * 不是 TransactionalMap 时照原来的方式复制一次，候选拿到可事务化的副本，提交后当前实例也换成它。
 * 正常路径不会走到：rewind 重建与冷恢复结束都直接生成 TransactionalMap，回归测试逐事件断言这一点。
 * 保留它是为了这条不变量被破坏时退化为整份复制（只是变慢），而不是共享一张无法回滚的普通 Map。
 */
export function shareForTransaction<K, V>(
  map: Map<K, V>,
  transactions: TransactionalMap<unknown, unknown>[],
): Map<K, V> {
  if (!(map instanceof TransactionalMap)) return new TransactionalMap(map);
  map.beginTransaction();
  transactions.push(map as TransactionalMap<unknown, unknown>);
  return map;
}

export function isAskUserQuestionToolName(value: string | undefined): boolean {
  return value === "AskUserQuestion";
}

export function toProtocolToolCallDisplay(
  display: ToolResultDisplayPayload | undefined,
): ToolCallDisplay | undefined {
  if (!display) return undefined;
  switch (display.kind) {
    case "node_repl_images":
    case "task_output":
    case "respond_to_coordinator":
    case "mcp_tool":

    case "list_models":
    default:
      return undefined;
  }
}

export function stringifyToolInput(input: unknown): string {
  try {
    return JSON.stringify(input ?? {}) ?? "{}";
  } catch {
    return "{}";
  }
}

export function isExitPlanModeToolName(value: string | undefined): boolean {
  return value === "ExitPlanMode";
}

export function createExitPlanModeApprovalQuestion(reason: string): UserInputQuestionPayload {
  return {
    question: reason,
    header: "Plan",
    options: [
      {
        value: "approve",
        label: "Approve",
        description: "Exit plan mode and start implementation.",
      },
    ],
  };
}

export function readAskUserQuestionPayloadQuestions(input: unknown): UserInputQuestionPayload[] {
  const rawQuestions = readRawAskUserQuestions(input);
  return rawQuestions
    .map(normalizeAskUserQuestionPayloadQuestion)
    .filter((question): question is UserInputQuestionPayload => question !== null);
}

export function readRawAskUserQuestions(input: unknown): unknown[] {
  if (!isPlainRecord(input)) {
    return [];
  }
  if (Array.isArray(input.questions)) {
    return input.questions;
  }
  return typeof input.question === "string" && Array.isArray(input.options) ? [input] : [];
}

export function normalizeAskUserQuestionPayloadQuestion(
  value: unknown,
): UserInputQuestionPayload | null {
  if (!isPlainRecord(value)) {
    return null;
  }
  const question = nonEmptyString(value.question);
  const header = nonEmptyString(value.header) ?? question;
  const rawOptions = Array.isArray(value.options) ? value.options : [];
  const options = rawOptions
    .map(normalizeAskUserQuestionPayloadOption)
    .filter((option): option is UserInputQuestionPayload["options"][number] => option !== null);
  if (!question || !header || options.length === 0) {
    return null;
  }
  return {
    question,
    header,
    options,
    ...(value.multiSelect === true ? { multiSelect: true } : {}),
  };
}

export function normalizeAskUserQuestionPayloadOption(
  value: unknown,
): UserInputQuestionPayload["options"][number] | null {
  if (!isPlainRecord(value)) {
    return null;
  }
  const label = nonEmptyString(value.label) ?? nonEmptyString(value.value);
  const optionValue = nonEmptyString(value.value) ?? label;
  if (!label || !optionValue) {
    return null;
  }
  return {
    value: optionValue,
    label,
    ...(typeof value.description === "string" ? { description: value.description } : {}),
    ...(typeof value.preview === "string" ? { preview: value.preview } : {}),
  };
}

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}
