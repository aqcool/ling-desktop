import type {
  AssistantTextRow,
  ConversationDelta,
  ConversationRow,
  ConversationRowTarget,
  RowActions,
  TurnHeaderRow,
} from "@ling/shared/ling-protocol-v4";
import { applyConversationDeltas } from "@ling/shared/ling-protocol-v4";
import { availabilityContextOf, computeAvailability } from "./projection-state.js";
import { ProjectionState } from "./product-state.js";
import {
  type ConversationEditTarget,
  type ConversationRowTargetAction,
  type ConversationRowTargetResolution,
  type StableForkCandidateResolution,
  ROW_ACTIONS_UNCHANGED,
  nextRowActions,
  TURN_HEADER_ACTION_GROUPS,
  USER_INPUT_ACTION_GROUPS,
  ASSISTANT_TEXT_ACTION_GROUPS,
} from "./product-shared.js";
import { findRow } from "./product-rows.js";

export function getMessageIdForRow(projectionState: ProjectionState, rowId: number): string | null {
  return projectionState.messageIdByRowId.get(rowId) ?? null;
}

export function getEntityIdForRow(projectionState: ProjectionState, rowId: number): string | null {
  return projectionState.entityIdByRowId.get(rowId) ?? null;
}

export function resolveEditTarget(
  projectionState: ProjectionState,
  rowId: number,
): ConversationEditTarget | null {
  if (!isLatestEditableUserRow(projectionState, rowId)) return null;
  const entityId = projectionState.entityIdByRowId.get(rowId);
  return entityId ? resolveEditTargetByEntityId(projectionState, entityId) : null;
}

export function resolveEditTargetByEntityId(
  projectionState: ProjectionState,
  entityId: string,
): ConversationEditTarget | null {
  if (entityId !== projectionState.currentEditableEntityId) return null;
  const target = projectionState.editTargetByEntityId.get(entityId);
  return target ? { ...target, intent: { ...target.intent } } : null;
}

export function resolveRowActionTarget(
  projectionState: ProjectionState,
  target: ConversationRowTarget,
  action: ConversationRowTargetAction,
): ConversationRowTargetResolution {
  const row = findRow(projectionState, target.rowId);
  if (!row || projectionState.entityIdByRowId.get(target.rowId) !== target.entityId) {
    return { ok: false, status: "stale", reasonCode: "proto.staleTarget" };
  }
  if (action === "editUserQuery") {
    const editTarget = resolveEditTargetByEntityId(projectionState, target.entityId);
    if (row.actions?.canEdit !== true || !row.actions.editDisposition || !editTarget) {
      return {
        ok: false,
        status: "rejected",
        reasonCode: "guard.actionUnavailable",
      };
    }
    return { ok: true, action, row, editTarget };
  }
  if (action === "retryTurn") {
    const messageId = projectionState.messageIdByRowId.get(row.rowId);
    const userRow = projectionState.snapshot.rows.window.find(
      (candidate) =>
        candidate.turnId === row.turnId &&
        candidate.kind === "userInput" &&
        candidate.origin === "realUser",
    );
    const userEntityId = userRow ? projectionState.entityIdByRowId.get(userRow.rowId) : undefined;
    const editTarget = userEntityId
      ? projectionState.editTargetByEntityId.get(userEntityId)
      : undefined;
    if (row.actions?.canRetry !== true || !messageId || !editTarget) {
      return {
        ok: false,
        status: "rejected",
        reasonCode: "guard.actionUnavailable",
      };
    }
    return { ok: true, action, row, messageId, editTarget };
  }
  if (action === "forkAssistant") {
    const messageId = projectionState.messageIdByRowId.get(row.rowId);
    // 行级资格与 session 锁分开下发（02-projection「会话锁与行级资格」），这里取两者的与。
    if (
      row.actions?.canFork !== true ||
      !projectionState.snapshot.availability.fork.allowed ||
      !messageId
    ) {
      return {
        ok: false,
        status: "rejected",
        reasonCode: "guard.actionUnavailable",
      };
    }
    return { ok: true, action, row, messageId };
  }
  if (action === "setAssistantFeedback") {
    const messageId = projectionState.messageIdByRowId.get(row.rowId);
    if (row.kind !== "assistantText" || !messageId) {
      return {
        ok: false,
        status: "rejected",
        reasonCode: "guard.actionUnavailable",
      };
    }
    return { ok: true, action, row, messageId };
  }
  if (action === "setHighspeedMetrics") {
    const messageId = projectionState.messageIdByRowId.get(row.rowId);
    if (row.kind !== "userInput" || !row.highspeed || !messageId) {
      return {
        ok: false,
        status: "rejected",
        reasonCode: "guard.actionUnavailable",
      };
    }
    return { ok: true, action, row, messageId };
  }
  if (row.kind !== "turnHeader") {
    return {
      ok: false,
      status: "rejected",
      reasonCode: "guard.actionUnavailable",
    };
  }
  if (
    (action === "applyFileRewind" || action === "fileRewindPreview") &&
    (!row.fileChanges ||
      row.actions?.canRewindFiles !== true ||
      // CLI 自己的快照总带 rewindFiles；schema 的 optional 只为客户端兼容旧 CLI。
      projectionState.snapshot.availability.rewindFiles?.allowed !== true)
  ) {
    return {
      ok: false,
      status: "rejected",
      reasonCode: "guard.actionUnavailable",
    };
  }
  return {
    ok: true,
    action,
    row,
    messageIds: getMessageIdsForTurnRow(projectionState, row.rowId),
  };
}

export function getMessageIdsForTurnRow(projectionState: ProjectionState, rowId: number): string[] {
  const row = findRow(projectionState, rowId);
  if (!row) return [];
  const messageIds = new Set<string>();
  const runtimeTurnId = projectionState.runtimeTurnIdByProductTurnId.get(row.turnId);
  // Bug 原因：model-only turn 不生成可见 userInput row，过去只扫描 row 会漏掉
  // checkpoint 使用的隐藏 user messageId。新 turn 有持久消息时 productTurnId
  // 就是该 messageId；把它作为精确锚点后无需扩大 runtime turn 的兜底范围。
  if (runtimeTurnId && runtimeTurnId !== row.turnId) {
    messageIds.add(row.turnId);
  }
  for (const candidate of projectionState.snapshot.rows.window) {
    if (candidate.turnId !== row.turnId) continue;
    const messageId = projectionState.messageIdByRowId.get(candidate.rowId);
    if (messageId) messageIds.add(messageId);
  }
  for (const [messageId, continuationRowId] of projectionState.outputContinuationRowIdByMessageId) {
    const continuationRow = findRow(projectionState, continuationRowId);
    if (continuationRow?.turnId === row.turnId) messageIds.add(messageId);
  }
  return [...messageIds];
}

export function isLatestAssistantSegmentRow(
  projectionState: ProjectionState,
  rowId: number,
): boolean {
  const row = findRow(projectionState, rowId);
  if (row?.kind !== "assistantText") return false;
  for (let index = projectionState.snapshot.rows.window.length - 1; index >= 0; index -= 1) {
    const candidate = projectionState.snapshot.rows.window[index]!;
    if (candidate.kind === "assistantText" && candidate.turnId === row.turnId) {
      return candidate.rowId === rowId;
    }
  }
  return false;
}

export function resolveStableForkCandidate(
  projectionState: ProjectionState,
  rowId: number,
): StableForkCandidateResolution {
  if (projectionState.snapshot.control.activeWorks.some((work) => work.kind === "compact")) {
    return { ok: false, reasonCode: "guard.compactOperationLock" };
  }
  const row = findRow(projectionState, rowId);
  if (row?.kind !== "assistantText") {
    return { ok: false, reasonCode: "guard.forkAssistantOnly" };
  }
  const headerRowId = projectionState.turnHeaderRowIdByTurnId.get(row.turnId);
  const header = headerRowId === undefined ? undefined : findRow(projectionState, headerRowId);
  if (
    row.state !== "complete" ||
    row.actions?.canFork !== true ||
    header?.kind !== "turnHeader" ||
    header.state !== "completedSuccess" ||
    !isLatestAssistantSegmentRow(projectionState, rowId)
  ) {
    return { ok: false, reasonCode: "guard.forkTargetNotStable" };
  }
  const boundaryMessageId = projectionState.messageIdByRowId.get(rowId);
  if (!boundaryMessageId) {
    return { ok: false, reasonCode: "guard.forkTargetAmbiguous" };
  }
  const startMessageId =
    projectionState.snapshot.rows.window
      .filter((candidate) => candidate.turnId === row.turnId && candidate.kind === "userInput")
      .map((candidate) => projectionState.messageIdByRowId.get(candidate.rowId))
      .find((messageId): messageId is string => Boolean(messageId)) ?? null;
  return {
    ok: true,
    candidate: {
      productTurnId: row.turnId,
      transcriptTurnId: projectionState.runtimeTurnIdByProductTurnId.get(row.turnId) ?? row.turnId,
      startMessageId,
      boundaryMessageId,
    },
  };
}

export function isLatestRetryAssistantRow(
  projectionState: ProjectionState,
  rowId: number,
): boolean {
  const row = findRow(projectionState, rowId);
  return Boolean(
    row?.kind === "assistantText" &&
    row.actions?.canRetry === true &&
    projectionState.messageIdByRowId.has(rowId),
  );
}

export function isLatestEditableUserRow(projectionState: ProjectionState, rowId: number): boolean {
  const row = findRow(projectionState, rowId);
  return Boolean(
    row?.kind === "userInput" &&
    row.origin === "realUser" &&
    row.actions?.canEdit === true &&
    projectionState.messageIdByRowId.has(rowId),
  );
}

export function getTurnIdForRow(projectionState: ProjectionState, rowId: number): string | null {
  return findRow(projectionState, rowId)?.turnId ?? null;
}

/**
 * live 事件的 actions 物化准入（docs/v4-refactor/02-projection.md「命令 actions 的物化时机」）。
 *
 * 性能问题根因：每个 token 都整窗物化 actions（建全行 Map、倒序扫描、逐行 JSON 比较），长会话
 * 流式输出时 CLI 每个事件的成本随历史线性增长（8000 行时每个事件超过 1ms）。
 *
 * 物化读取：prospective 行的种类、状态、轮次、userInput.origin、rowId 顺序与现有 actions，
 * turnHeader 的 fileChanges.state，control 的 phase 与 activeWorks，goal.status、queue 与
 * pendingInteractions，以及 messageIdByRowId / entityIdByRowId / editTargetByEntityId /
 * turnHeaderRowIdByTurnId 侧表；输出行 actions、availability 并写 currentEditableEntityId。
 * row.delta 只追加文本字段，流式追加路径也不写这些侧表，所以当本事件归约结果全是 row.delta
 * （或为空）时，物化结果必为空、可编辑目标不变。
 * 流式追加也可能附带其他增量（清除 apiRetry 的 state.updated、subagent 增量），这时照常物化。
 *
 * 前提：事件到达前 actions 已与当前状态一致。其他 live 事件都会物化，cold batch 结束时收敛一次；
 * 新增只产生 row.delta 却改写上述输入的 reducer，或在事件之外改写这些输入的写入方，必须自己物化。
 */
export function shouldMaterializeCommandRowActions(
  streamingAppend: boolean,
  reduced: readonly ConversationDelta[],
): boolean {
  return !streamingAppend || reduced.some((delta) => delta.op !== "row.delta");
}

/**
 * 基于本事件归约后的 prospective rows 原子生成行 actions 与 session availability。
 * action=true 必须蕴含命令层同 revision 下能解析出持久 message target；最新目标
 * 改变时同时 upsert 旧、新两行，客户端不需要按数组位置补推断。
 *
 * fork / 文件撤销的 session 锁（compact、active work、pending interaction）只写进
 * availability，不写进 canFork / canRewindFiles。性能问题根因：锁写在行上时，每轮开始/结束、
 * compact 开始/结束都要给全部历史行各发一条 row.upserted，长会话（8100 行）单次归约
 * 150–330ms，并超过订阅缓冲上限退化为 snapshot 重发（02-projection「会话锁与行级资格」）。
 *
 * 函数名沿用只产出行 actions 时的旧名。现在它也产出 availability；暂不改名，避免牵动
 * product-projection-streaming-actions.test.ts 里按方法名观察物化的回归断言。
 *
 * 性能问题根因：整窗物化每个事件都为全部行建 rowId Map、再从头扫一遍找本轮用户行，并对每行
 * 展开 actions、做两次 JSON.stringify 比较；Node 合成回放 10800 行、运行中时单次约 4.6ms
 * （02-projection）。现在一遍正向扫描收集 turnHeader、每轮最新 assistant 和 retry 所需的本轮
 * 首条 realUser 行；逐行由 nextRowActions 先证明不变，证明不了才走原来的展开 + JSON 比较，
 * 所以输出与原实现逐字节一致。
 */
export function materializeCommandRowActions(
  projectionState: ProjectionState,
  reduced: ConversationDelta[],
): ConversationDelta[] {
  const prospective = applyConversationDeltas(projectionState.snapshot, reduced);
  const rows = prospective.rows.window;
  const availabilityContext = availabilityContextOf(prospective);
  const compactActive = availabilityContext.compacting;
  const completionBlockingActive = availabilityContext.activeWorkCount > 0;
  let latestEditable: ConversationRow | undefined;
  let latestAssistant: AssistantTextRow | undefined;
  for (let index = rows.length - 1; index >= 0; index -= 1) {
    const row = rows[index]!;
    if (
      !latestEditable &&
      !compactActive &&
      row.kind === "userInput" &&
      row.origin === "realUser"
    ) {
      latestEditable = row;
    }
    if (!latestAssistant && row.kind === "assistantText") {
      latestAssistant = row;
    }
    if (latestEditable && latestAssistant) break;
  }
  // retry 的前置条件不依赖下面的正向扫描。满足时，正向扫描顺带找本轮第一条 realUser 行：
  // 与原来的 rows.find 同一顺序、同一条件，结果相同，省掉一次全窗扫描。
  const retryCandidate =
    !completionBlockingActive &&
    latestAssistant?.state === "complete" &&
    projectionState.messageIdByRowId.has(latestAssistant.rowId)
      ? latestAssistant
      : undefined;
  const retryTurnId = retryCandidate?.turnId;
  // header 只经 turnHeaderRowIdByTurnId 按 rowId 查，原来的全行 Map 只用到这一种行。
  const headerByRowId = new Map<number, TurnHeaderRow>();
  const latestAssistantRowIdByTurn = new Map<string, number>();
  let canonicalUserRow: ConversationRow | undefined;
  for (const row of rows) {
    if (row.kind === "turnHeader") {
      headerByRowId.set(row.rowId, row);
      continue;
    }
    if (row.kind === "userInput") {
      if (
        canonicalUserRow === undefined &&
        row.turnId === retryTurnId &&
        row.origin === "realUser"
      ) {
        canonicalUserRow = row;
      }
      continue;
    }
    if (row.kind !== "assistantText") continue;
    const current = latestAssistantRowIdByTurn.get(row.turnId);
    if (current === undefined || row.rowId > current) {
      latestAssistantRowIdByTurn.set(row.turnId, row.rowId);
    }
  }
  const headerOfTurn = (turnId: string): TurnHeaderRow | undefined => {
    const headerId = projectionState.turnHeaderRowIdByTurnId.get(turnId);
    return headerId === undefined ? undefined : headerByRowId.get(headerId);
  };
  // 旧逻辑只按“最新完整 assistant”挑 retry，background result 的
  // synthetic turn 因此会错误获得入口；若只在 find 条件里过滤 synthetic，又会跳过
  // 最新 background assistant，让更早真实用户轮的 retry 复活。这里必须先锁定全时间线
  // 最新 assistant，再校验同轮 realUser canonical cause，保证普通 retry 不跨轮回退。
  const latestRetryable = (() => {
    if (!retryCandidate) return undefined;
    const header = headerOfTurn(retryCandidate.turnId);
    if (header === undefined || header.state === "running") return undefined;
    const canonicalUserEntityId = canonicalUserRow
      ? projectionState.entityIdByRowId.get(canonicalUserRow.rowId)
      : undefined;
    if (
      !canonicalUserEntityId ||
      !projectionState.editTargetByEntityId.has(canonicalUserEntityId)
    ) {
      return undefined;
    }
    return retryCandidate;
  })();
  const latestEditableEntityId =
    latestEditable === undefined
      ? null
      : (projectionState.entityIdByRowId.get(latestEditable.rowId) ?? null);
  // edit action 与命令 resolver 必须共用 canonical target authority。过去 drain 分支只
  // 登记 messageId，UI 因而显示 Edit，但提交必被 resolver 以 actionUnavailable 拒绝。
  const latestEditableRowId =
    latestEditable &&
    latestEditableEntityId &&
    projectionState.messageIdByRowId.has(latestEditable.rowId) &&
    projectionState.editTargetByEntityId.has(latestEditableEntityId)
      ? latestEditable.rowId
      : null;
  // entity target 历史表会保留旧记录；仅撤销 row action 不足以阻止
  // entityId 直查绕过 latest-only 语义。当前可编辑 authority 与 actions 在同一次
  // materialization 中更新，resolver 不再遍历 rows，也不把 rowId 当 canonical key。
  projectionState.currentEditableEntityId =
    latestEditableRowId === null ? null : latestEditableEntityId;
  const latestRetryableRowId = latestRetryable?.rowId ?? null;
  const deltas: ConversationDelta[] = [];

  for (const row of rows) {
    let nextActions: RowActions | undefined | typeof ROW_ACTIONS_UNCHANGED;
    if (row.kind === "turnHeader") {
      nextActions = nextRowActions(
        row.actions,
        TURN_HEADER_ACTION_GROUPS,
        row.state !== "running" && row.fileChanges?.state === "active",
      );
    } else if (row.kind === "userInput") {
      nextActions = nextRowActions(
        row.actions,
        USER_INPUT_ACTION_GROUPS,
        row.rowId === latestEditableRowId,
      );
    } else if (row.kind === "assistantText") {
      const header = headerOfTurn(row.turnId);
      const canFork =
        row.state === "complete" &&
        header?.state === "completedSuccess" &&
        latestAssistantRowIdByTurn.get(row.turnId) === row.rowId &&
        projectionState.messageIdByRowId.has(row.rowId);
      nextActions = nextRowActions(
        row.actions,
        ASSISTANT_TEXT_ACTION_GROUPS,
        row.rowId === latestRetryableRowId,
        canFork,
      );
    } else {
      continue;
    }
    if (nextActions === ROW_ACTIONS_UNCHANGED) continue;
    const nextRow: ConversationRow = { ...row, actions: nextActions };
    if (!nextActions) delete nextRow.actions;
    deltas.push({ op: "row.upserted", row: nextRow });
  }
  const availability = computeAvailability(availabilityContext);
  if (JSON.stringify(availability) !== JSON.stringify(prospective.availability)) {
    deltas.push({ op: "state.updated", patch: { availability } });
  }
  return deltas;
}

/** messageId → rowId 反查（messageIdByRowId 的逆向线性扫描；行数有界，无需额外索引）。 */
export function rowIdForMessageId(
  projectionState: ProjectionState,
  messageId: string,
): number | null {
  const continuationRowId = projectionState.outputContinuationRowIdByMessageId.get(messageId);
  if (continuationRowId !== undefined) return continuationRowId;
  for (const [rowId, mid] of projectionState.messageIdByRowId) {
    if (mid === messageId) return rowId;
  }
  return null;
}

export function getTurnRewindAnchor(
  projectionState: ProjectionState,
  rowId: number,
): string | null {
  return rewindAnchorForRows(projectionState, projectionState.snapshot.rows.window, rowId);
}

export function rewindAnchorForRows(
  projectionState: ProjectionState,
  rows: readonly ConversationRow[],
  rowId: number,
): string | null {
  const row = rows.find((candidate) => candidate.rowId === rowId);
  if (!row) return null;
  const turnId = row.turnId;
  for (const [candidateRowId, messageId] of projectionState.messageIdByRowId) {
    const candidate = rows.find((item) => item.rowId === candidateRowId);
    if (candidate && candidate.turnId === turnId) return messageId;
  }
  return null;
}

/**
 * real-user row 的展示身份与命令身份必须原子登记。
 * TurnSteerDrained 曾只写 messageId/entityId，漏写 edit target，
 * 导致 UI action 与 editUserQuery resolver 对同一行得出相反结论。
 */
export function registerCanonicalUserRowTarget(
  projectionState: ProjectionState,
  rowId: number,
  entityId: string,
  editTarget?: ConversationEditTarget,
): void {
  projectionState.entityIdByRowId.set(rowId, entityId);
  if (!editTarget) return;
  projectionState.messageIdByRowId.set(rowId, editTarget.transcriptMessageId);
  projectionState.editTargetByEntityId.set(entityId, editTarget);
}
