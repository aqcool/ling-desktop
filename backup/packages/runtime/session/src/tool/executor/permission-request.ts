import {
  CoreErrorType,
  createCoreError,
  type CollaborationMode,
  type PermissionBrokerRequest,
  type PermissionOptionsPolicy,
  type ToolResultDisplayPayload,
  type PermissionUpdate,
  type TraceContext,
} from "@ling/contracts";
import type { PermissionDecisionResult } from "../../permission/service.js";
import type { ExecutableToolCall } from "../types.js";
import { emitPermissionRequested } from "./events.js";
import { linkAbortSignal } from "./timeout.js";
import type { ToolExecutorDeps } from "./types.js";

export async function requestPermissionResponse(params: {
  deps: ToolExecutorDeps;
  toolCall: ExecutableToolCall;
  input: unknown;
  decision: PermissionDecisionResult;
  mode: CollaborationMode;
  requestId: string;
  traceContext: TraceContext;
  suggestedPermissionUpdates: PermissionUpdate[];
  approval?: { display?: ToolResultDisplayPayload; optionsPolicy?: PermissionOptionsPolicy };
  signal?: AbortSignal;
}) {
  const { deps, toolCall, input, decision, mode, requestId, traceContext, signal } = params;
  const controller = new AbortController();
  const unlink = linkAbortSignal(signal, controller);
  let published: Promise<void> | undefined;
  let registered: Promise<void> | undefined;
  const cancellation = Promise.withResolvers<never>();
  const onAbort = () =>
    cancellation.reject(
      createCoreError(CoreErrorType.ToolCancelled, "Permission request cancelled", {
        recoverable: true,
      }),
    );
  controller.signal.addEventListener("abort", onAbort, { once: true });
  if (controller.signal.aborted) onAbort();
  // 根因：先发布会让立即响应早于 deferred 登记；异步 broker 必须明确通知登记完成。
  const outcome = (async () => {
    const response = deps.permissionBroker.requestPermission(
      {
        input,
        mode,
        requestId,
        requestedAt: new Date(),
        reason: decision.reason ?? "Tool requires approval",
        riskLevel: decision.riskLevel,
        ruleId: decision.ruleId,
        sessionId: deps.sessionId,
        sideEffectScope: decision.sideEffectScope,
        suggestedPermissionUpdates: params.suggestedPermissionUpdates,
        ...(decision.approvalMode ? { approvalMode: decision.approvalMode } : {}),
        ...(params.approval?.optionsPolicy ? { optionsPolicy: params.approval.optionsPolicy } : {}),
        toolCallId: toolCall.id as PermissionBrokerRequest["toolCallId"],
        toolName: toolCall.name,
        traceId: traceContext.traceId,
        turnId: traceContext.turnId ?? deps.turnId,
      },
      { signal: controller.signal, timeoutMs: deps.permissionTimeoutMs },
    );
    registered = response.registered;
    const publish = async () => {
      // 登记可能晚于取消收口；不能重新发布已经失效的请求。
      if (controller.signal.aborted) return;
      await emitPermissionRequested(
        deps,
        toolCall,
        input,
        requestId,
        decision.riskLevel,
        decision.reason,
        params.suggestedPermissionUpdates,
        traceContext,
        { ...params.approval, approvalMode: decision.approvalMode },
      );
    };
    published = registered ? registered.then(publish) : publish();
    return response;
  })();
  try {
    // 登记/发布与应答共同完成才可执行；取消或应答失败不等待慢 IO 的登记。
    const [, settled] = await Promise.race([
      Promise.all([published, outcome]),
      cancellation.promise,
    ]);
    if (signal?.aborted)
      throw createCoreError(CoreErrorType.ToolCancelled, "Permission request cancelled", {
        recoverable: true,
      });
    return settled;
  } finally {
    controller.signal.removeEventListener("abort", onAbort);
    controller.abort();
    unlink();
  }
}
