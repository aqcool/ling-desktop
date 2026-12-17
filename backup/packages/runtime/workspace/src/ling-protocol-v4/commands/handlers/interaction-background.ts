import { permissionGrantMode } from "@ling/shared/ling-protocol-v4";
// 权限/后台命令组：resolveInteraction / cancelBackgroundWork。
// - resolveInteraction：前向命令收口反向请求（permission/AskUserQuestion），经
//   host.interactions（V4InteractionRegistry）投递给 broker 侧等待中的 deferred。
// - cancelBackgroundWork：直驱 core 的可选能力 cancelBackgroundTask（workId ≡ taskId）。
import type {
  CommandEnvelope,
  CommandPayloadMap,
  CommandResult,
} from "@ling/shared/ling-protocol-v4";
import { BACKGROUND_WORK_CANCEL_REJECTED_FAULT_PREFIX } from "@ling/shared/ling-protocol-v4";
import { requireRecord } from "../record-access.js";
import type { V4CommandCoreHost } from "../types.js";

/**
 * 能力不支持错误：会话 runtime 未实现可选能力时抛出（对照旧 server-operations.ts
 * cancelBackgroundTask 的 ProtocolRequestError -32031 语义）。v4 侧不再用 JSON-RPC
 * 错误码，改用带 reasonCode 的结构化 Error（fault 命名空间），网关据此收口 ACK。
 */
export class V4CapabilityUnsupportedError extends Error {
  readonly reasonCode = "fault.command.capabilityUnsupported";

  constructor(capability: string, sessionId: string) {
    super(`capability not supported by this session runtime: ${capability} (session ${sessionId})`);
    this.name = "V4CapabilityUnsupportedError";
  }
}

/**
 * resolveInteraction：投递应答给等待中的反向请求（interaction-broker 的 race deferred）。
 *
 * 语义保真（勘查结论）：
 * - 未命中（delivered === false，交互已被应答/已注销/未知 id）按幂等成功收口，不抛错——
 *   多端先到先得，晚到应答是无害幂等操作，抛 failed 会误导客户端。
 * - 不做 requireRecord：晚到应答可能发生在会话已收口/删除之后，同样必须无害；
 *   登记表按 interactionId 全局寻址，不依赖 record 存在。
 */
async function resolveInteraction(
  host: V4CommandCoreHost,
  envelope: CommandEnvelope,
): Promise<CommandResult | undefined> {
  const payload = envelope.payload as CommandPayloadMap["resolveInteraction"];
  const mode = permissionGrantMode(payload.answer.optionId);
  const delivered = mode
    ? ((await host.interactions?.resolvePermissionMode(
        payload.interactionId,
        envelope.sessionId!,
        mode,
      )) ?? false)
    : (host.interactions?.resolve(payload.interactionId, payload.answer, envelope.sessionId) ??
      false);
  // 未命中也会返回 accepted；只有实际提交的授权才能作为新会话默认权限的依据。
  if (delivered && mode) {
    return {
      type: "resolveInteraction",
      resolvedBy: { clientId: envelope.clientId, optionId: payload.answer.optionId },
    };
  }
  if (!delivered) {
    host.logger?.info?.("v4 resolveInteraction no pending interaction (idempotent)", {
      event: "ling_protocol.v4.interaction_already_resolved",
      interactionId: payload.interactionId,
      sessionId: envelope.sessionId,
    });
  }
  return undefined;
}

async function snoozeInteractionAutoResolution(
  host: V4CommandCoreHost,
  envelope: CommandEnvelope,
): Promise<CommandResult | undefined> {
  const payload = envelope.payload as CommandPayloadMap["snoozeInteractionAutoResolution"];
  const snoozed = (await host.interactions?.snoozeAutoResolution(payload.interactionId)) ?? false;
  if (!snoozed) {
    host.logger?.info?.("v4 snoozeInteractionAutoResolution no active countdown (idempotent)", {
      event: "ling_protocol.v4.interaction_auto_resolution_already_snoozed",
      interactionId: payload.interactionId,
      sessionId: envelope.sessionId,
    });
  }
  return undefined;
}

/**
 * cancelBackgroundWork 的业务拒绝：core 明确回「没有取消任何东西」（reason 在场）。
 *
 * 老 run 被冷回放误留在 running 时，详情页的 Cancel 可点，
 * 命令直达 core 却查无此任务（`background_task_not_found`）；旧 handler 把结构化结果整个丢掉、
 * 回 accepted，用户面前于是「点了没反应」。core 的 reason 是唯一权威，这里只做前缀搬运。
 */
class V4BackgroundWorkCancelRejectedError extends Error {
  readonly reasonCode: string;
  constructor(reason: string, workId: string) {
    super(`background work ${workId} was not cancelled: ${reason}`);
    this.name = "V4BackgroundWorkCancelRejectedError";
    this.reasonCode = `${BACKGROUND_WORK_CANCEL_REJECTED_FAULT_PREFIX}${reason.replace(/^background_task_/, "")}`;
  }
}

/**
 * cancelBackgroundWork：workId ≡ 旧 taskId 直传 core。
 * - cancelBackgroundTask 是 LingApp 可选能力：不存在 → 抛能力不支持（见上）。
 * - core 回 `reason`（不存在 / 已终结 / 类型不支持）→ 以 `fault.command.backgroundWorkCancelRejected.<reason>`
 *   的 reasonCode 回 ACK；真取消了或返回值缺席（stub 宿主）才是 accepted。
 * - 不需要 legacy 广播：BackgroundTask*（Started/Updated/Completed）生命周期事件
 *   由 core 直接 emit，v4 投影（product-projection backgroundWorks）自收口——
 *   对照旧 op 的 afterStateMutation("background_task_cancelled")，v4 面无此义务。
 */
async function cancelBackgroundWork(
  host: V4CommandCoreHost,
  envelope: CommandEnvelope,
): Promise<CommandResult | undefined> {
  const payload = envelope.payload as CommandPayloadMap["cancelBackgroundWork"];
  const record = requireRecord(host, envelope.sessionId);
  if (!record.app.cancelBackgroundTask) {
    throw new V4CapabilityUnsupportedError("cancelBackgroundTask", record.app.sessionId);
  }
  // 注意：方法必须经 app 调用（不可解构，实现可能依赖 this 绑定）。
  const result = await record.app.cancelBackgroundTask(payload.workId);
  if (result?.reason !== undefined) {
    throw new V4BackgroundWorkCancelRejectedError(result.reason, payload.workId);
  }
  return undefined;
}

class V4SubagentStopRejectedError extends Error {
  readonly reasonCode: string;
  constructor(reason: string, taskId: string) {
    super(`subagent ${taskId} was not stopped: ${reason}`);
    this.name = "V4SubagentStopRejectedError";
    this.reasonCode = `fault.command.subagentStopRejected.${reason.replace(/^background_task_/, "")}`;
  }
}

async function stopSubagent(
  host: V4CommandCoreHost,
  envelope: CommandEnvelope,
): Promise<CommandResult | undefined> {
  const payload = envelope.payload as CommandPayloadMap["stopSubagent"];
  const record = requireRecord(host, envelope.sessionId);
  if (!record.app.runtime?.stopBackgroundTask) {
    throw new V4CapabilityUnsupportedError("stopBackgroundTask", record.app.sessionId);
  }
  const result = await record.app.runtime.stopBackgroundTask(payload.taskId, {
    expectedExecutionId: payload.executionId,
    initiator: "user",
    strict: true,
  });
  if (!result.ok) throw new V4SubagentStopRejectedError(result.reason, payload.taskId);
  return undefined;
}

export const interactionBackgroundHandlers = {
  resolveInteraction,
  snoozeInteractionAutoResolution,
  cancelBackgroundWork,
  stopSubagent,
};
