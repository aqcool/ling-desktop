import { PERMISSION_FULL_ACCESS_OPTION_ID } from "@ling/shared/ling-protocol-v4";
import type {
  PermissionDeniedPayload,
  PermissionRequestedPayload,
  PermissionResolvedPayload,
  SessionEvent,
  UserInputAutoResolutionUpdatedPayload,
} from "@ling/contracts";

import type {
  ConversationDelta,
  PendingInteraction,
  ToolCallRow,
} from "@ling/shared/ling-protocol-v4";
import {
  SESSION_ALLOW_PERMISSION_OPTION_KIND,
  buildProtocolPermissionOptions,
} from "../permission-options.js";
import { ProjectionState } from "./product-state.js";
import { findToolRow, ms } from "./product-rows.js";
import {
  isAskUserQuestionToolName,
  readAskUserQuestionPayloadQuestions,
  toProtocolToolCallDisplay,
} from "./product-shared.js";

// ── 权限交互（阻塞交互 → 状态）──

export function onPermissionRequested(
  projectionState: ProjectionState,
  event: SessionEvent,
): ConversationDelta[] {
  const payload = event.payload as PermissionRequestedPayload;
  const toolCallId = String(payload.toolCallId);
  const interactionId = payload.requestId ?? `perm-${toolCallId}`;
  const interaction = createPendingInteractionFromPermissionEvent(
    projectionState,
    event,
    payload,
    toolCallId,
    interactionId,
  );
  const deltas: ConversationDelta[] = [];
  const row = findToolRow(projectionState, toolCallId);
  if (row) {
    deltas.push({
      op: "row.upserted",
      row: {
        ...row,
        status: "pendingApproval",
        approvalInteractionId: interactionId,
      },
    });
  }
  deltas.push({
    op: "state.updated",
    patch: {
      pendingInteractions: [...projectionState.snapshot.pendingInteractions, interaction],
    },
  });
  return deltas;
}

export function createPendingInteractionFromPermissionEvent(
  projectionState: ProjectionState,
  event: SessionEvent,
  payload: PermissionRequestedPayload,
  toolCallId: string,
  interactionId: string,
): PendingInteraction {
  if (isAskUserQuestionToolName(payload.toolName)) {
    // AskUserQuestion 的 permission_requested 只是 runtime 等待态；
    // v4 UI 需要结构化 questions 才能回填 answers，而不是 Allow/Deny 权限弹窗。
    return {
      interactionId,
      kind: "userInput",
      anchorRowId: projectionState.toolRowIdByCallId.get(toolCallId) ?? null,
      createdAt: ms(event),
      payload: {
        kind: "userInput",
        prompt: payload.reason,
        freeText: true,
        toolCallId,
        toolName: payload.toolName,
        traceId: event.traceId,
        input: payload.input,
        schema: { toolName: payload.toolName },
        questions: readAskUserQuestionPayloadQuestions(payload.input),
        ...(payload.origin ? { origin: payload.origin } : {}),
      },
    };
  }
  const askDisplay = toProtocolToolCallDisplay(payload.display);
  return {
    interactionId,
    kind: "permission",
    anchorRowId: projectionState.toolRowIdByCallId.get(toolCallId) ?? null,
    createdAt: ms(event),
    payload: {
      kind: "permission",
      toolCallId,
      toolName: payload.toolName,
      summary: payload.reason,
      detail: payload.input,
      freeText: true,
      ...(payload.fullAccessSupported === true && !payload.origin && !payload.optionsPolicy
        ? payload.approvalMode === "user-once"
          ? { modeSwitch: "fullAccessOnly" as const }
          : {
              modeSwitch: "choose" as const,
              fullAccessOption: {
                optionId: PERMISSION_FULL_ACCESS_OPTION_ID,
                label: "Full access",
                kind: "custom" as const,
                response: {
                  decision: "deny" as const,
                  reason: "Full access requires V4 approval",
                },
              },
            }
        : {}),
      ...(payload.origin ? { origin: payload.origin } : {}),
      ...(askDisplay ? { display: askDisplay } : {}),
      options: buildProtocolPermissionOptions({
        approvalMode: payload.approvalMode,
        input: payload.input,
        suggestedPermissionUpdates: payload.suggestedPermissionUpdates,
        ...(payload.optionsPolicy ? { optionsPolicy: payload.optionsPolicy } : {}),
        toolName: payload.toolName,
      }).map((option) => ({
        optionId:
          option.kind === "allow_once"
            ? "allowOnce"
            : option.kind === "allow_always"
              ? "allowAlways"
              : option.optionId,
        label: option.name,
        // 会话免确认的 kind 映到闭集里的 allowAlways（排序槽位 / 样式与 always allow 同），
        // optionId 原样 allowSession——broker 靠它精确命中，GUI 靠 name 本地化。
        kind:
          option.kind === "allow_once"
            ? ("allowOnce" as const)
            : option.kind === "allow_always" || option.kind === SESSION_ALLOW_PERMISSION_OPTION_KIND
              ? ("allowAlways" as const)
              : ("deny" as const),
        response: option.response,
      })),
    },
  };
}

export function onPermissionResolved(
  projectionState: ProjectionState,
  event: SessionEvent,
): ConversationDelta[] {
  const payload = event.payload as PermissionResolvedPayload;
  return settlePermission(
    projectionState,
    String(payload.toolCallId),
    payload.decision === "deny" ? "cancelled" : "running",
  );
}

export function onPermissionDenied(
  projectionState: ProjectionState,
  event: SessionEvent,
): ConversationDelta[] {
  const payload = event.payload as PermissionDeniedPayload;
  return settlePermission(projectionState, String(payload.toolCallId), "cancelled");
}

export function onUserInputAutoResolutionUpdated(
  projectionState: ProjectionState,
  event: SessionEvent,
): ConversationDelta[] {
  const payload = event.payload as UserInputAutoResolutionUpdatedPayload;
  let changed = false;
  const pendingInteractions = projectionState.snapshot.pendingInteractions.map((interaction) => {
    if (
      interaction.interactionId !== payload.interactionId ||
      interaction.payload.kind !== "userInput"
    ) {
      return interaction;
    }
    changed = true;
    return {
      ...interaction,
      autoResolution: payload.autoResolution,
    };
  });
  return changed ? [{ op: "state.updated", patch: { pendingInteractions } }] : [];
}

export function settlePermission(
  projectionState: ProjectionState,
  toolCallId: string,
  status: ToolCallRow["status"],
): ConversationDelta[] {
  const deltas: ConversationDelta[] = [];
  const row = findToolRow(projectionState, toolCallId);
  if (row) {
    const next: ToolCallRow = { ...row, status };
    delete next.approvalInteractionId;
    deltas.push({ op: "row.upserted", row: next });
  }
  const remaining = projectionState.snapshot.pendingInteractions.filter(
    (item) =>
      !(
        (item.payload.kind === "permission" || item.payload.kind === "userInput") &&
        item.payload.toolCallId === toolCallId
      ),
  );
  if (remaining.length !== projectionState.snapshot.pendingInteractions.length) {
    deltas.push({
      op: "state.updated",
      patch: { pendingInteractions: remaining },
    });
  }
  return deltas;
}
