import { completeNewModelSelection } from "@ling/provider";
import { useCallback, useEffect, useRef, useState } from "react";
import { buildCustomSupplierKey, LING_AGENT_PROVIDER } from "@ling/shared";
import type { CommandAck, CommandType } from "@ling/shared/ling-protocol-v4";
import { logger } from "@/logger.js";
import { toast } from "@/components/ui/toast.js";
import { prepareWorkspaceWithLingSessionService } from "@/hooks/useWorkspacePrepare.js";
import { decodeCustomModelValue, encodeCustomModelValue } from "@/lib/lingCustomModelValue.js";
import { parseModelPickerValue } from "@/lib/lingSessionProjection.js";
import { buildDraftCreateConfigPayload } from "@/composer/useDraftConfigControl.js";
import type { ModelSelectionSource } from "@/composer/ComposerToolbar.js";
import { useLingSessionStore } from "@/store/lingSessionStore.js";
import { recordCommandAck } from "@/transport/commandAckObservability.js";
import { parseVisibleSlashCommand } from "@/composer/slashCommands.js";
import { isProviderNotReadyError } from "@/lib/chatPrepareError.js";
import type { resolvePaneProps } from "./resolvePaneProps.js";
import type { usePaneSession } from "./usePaneSession.js";
import type { usePanePresentation } from "./usePanePresentation.js";
import type { usePaneCommands } from "./usePaneCommands.js";
import type { usePaneRuntime } from "./usePaneRuntime.js";
import type { usePaneSubmission } from "./usePaneSubmission.js";

export function usePaneConfiguration(
  paneProps: ReturnType<typeof resolvePaneProps>,
  paneSession: ReturnType<typeof usePaneSession>,
  panePresentation: ReturnType<typeof usePanePresentation>,
  paneCommands: ReturnType<typeof usePaneCommands>,
  paneRuntime: ReturnType<typeof usePaneRuntime>,
  paneSubmission: ReturnType<typeof usePaneSubmission>,
) {
  const { sessionId, provider, workspacePath, workspaceIdentity } = paneProps;
  const { snapshotRef, workspaceKey, intl, lingTaskService, lingSessionService } = paneSession;
  const {
    draftConfigRef,
    configCommandBarrier,
    handleDraftSelectModel,
    modelSelectionDisplayView,
    handleDraftSelectThought,
    modelSelectionView,
    handleDraftSwitchMode,
    createSubmissionFromComposer,
  } = panePresentation;
  const {
    dispatchCommand,
    appFollowupMode,
    snapshotRevision,
    snapshotSessionId,
    snapshotFollowupMode,
  } = paneCommands;
  const {
    prewarmBindingRef,
    ensureDraftPrewarmConfigBeforeSendRef,
    prewarmSessionId,
    showModelChangeNotice,
  } = paneRuntime;
  const { dispatchSlashCommand } = paneSubmission;

  // 配置面 CAS 命令的 stale 重试。模型→思考深度→模式连续操作时，前一条命令的
  // revision bump 可能尚未回流到本地投影，直接用本地 revision 会被 CAS 判 stale。
  // stale ack 带 revisionAtDecision（CLI 当前 revision），用它重试即可收敛（有界 3 次）。
  // m5：目标 = effective session（已绑定会话或草稿预热会话）；投影必须与目标
  // 同源（snapshot.sessionId 校验），防止预热切换瞬间用错 revision。
  const dispatchConfigCas = useCallback(
    async (
      type: CommandType,
      payload: Record<string, unknown>,
      options?: { initialBaseRevision?: number; targetSessionId?: string },
    ): Promise<CommandAck | null> => {
      const targetSessionId =
        options?.targetSessionId ?? sessionId ?? prewarmBindingRef.current?.sessionId ?? null;
      const current = snapshotRef.current;
      if (!targetSessionId) {
        recordCommandAck({
          type: `ui:${type}`,
          status: "skipped",
          reasonCode: "no-session",
          at: Date.now(),
        });
        return null;
      }
      // draft 预热会话已经创建、snapshot 尚未投影时，旧逻辑直接跳过
      // 配置 CAS；首发随后沿用 runtime 的 build 缺省。CAS 本身支持 stale revision
      // 回包重试，因此无 snapshot 时从 0 起步也能确定收敛，不能把“未投影”当成功。
      let baseRevision =
        options?.initialBaseRevision ??
        (current?.sessionId === targetSessionId ? current.revision : 0);
      let lastAck: CommandAck | null = null;
      try {
        for (let attempt = 0; attempt < 3; attempt++) {
          const ack = await dispatchCommand(type, payload, targetSessionId, baseRevision);
          lastAck = ack;
          if (ack.status === "stale") {
            baseRevision = ack.revisionAtDecision;
            continue;
          }
          if (ack.status !== "accepted" && ack.status !== "noop") {
            logger.warn(`[pane] ${type} 被拒绝: ${ack.status} ${ack.reasonCode ?? ""}`);
          }
          return ack;
        }
        logger.warn(`[pane] ${type} 连续 stale，放弃重试`);
        return lastAck;
      } catch (error) {
        if (isProviderNotReadyError(error)) {
          // provider readiness 竞态被配置 CAS 吞成 null 后，首发会改写成
          // missing-ack，草稿页无法恢复成模型配置引导。确定性启动门禁必须原样上抛。
          throw error;
        }
        // 生产 renderer 日志关闭，异常也进 ack 调试缓冲，避免静默丢失。
        recordCommandAck({
          type: `ui:${type}`,
          status: "dispatch-error",
          reasonCode: String(error),
          at: Date.now(),
        });
        logger.warn(`[pane] ${type} 失败: ${String(error)}`);
        return null;
      }
    },
    [dispatchCommand, sessionId, snapshotRef, prewarmBindingRef],
  );

  const ensureDraftPrewarmConfigBeforeSend = useCallback(
    async (targetSessionId: string) => {
      // followupMode 仍是 Session 行为设置；模型与模式属于本次 Submission，随 sendText
      // 原子提交，不能在发送前通过 CAS 改写共享 Session。
      const desiredConfig = buildDraftCreateConfigPayload(
        draftConfigRef.current,
        appFollowupMode,
      ).config;
      if (!desiredConfig) return;
      const projectedConfig =
        snapshotRef.current?.sessionId === targetSessionId ? snapshotRef.current.config : null;

      const requireAcceptedConfigAck = (type: CommandType, ack: CommandAck | null) => {
        if (
          ack &&
          (ack.status === "accepted" || ack.status === "noop" || ack.status === "duplicate")
        ) {
          return;
        }
        throw new Error(
          `${type} 未在首发前收敛: ${ack?.status ?? "missing-ack"} ${ack?.reasonCode ?? ""}`,
        );
      };

      if (
        desiredConfig.followupMode &&
        desiredConfig.followupMode !== projectedConfig?.followupMode
      ) {
        const ack = await dispatchConfigCas(
          "setFollowupMode",
          { mode: desiredConfig.followupMode },
          { targetSessionId },
        );
        requireAcceptedConfigAck("setFollowupMode", ack);
      }
    },
    [appFollowupMode, dispatchConfigCas, draftConfigRef, snapshotRef],
  );

  ensureDraftPrewarmConfigBeforeSendRef.current = ensureDraftPrewarmConfigBeforeSend;

  const followupModeSyncKeyRef = useRef<string | null>(null);

  useEffect(() => {
    const targetSessionId = sessionId ?? prewarmSessionId;
    if (!targetSessionId || !appFollowupMode || snapshotRevision === null) return;
    if (snapshotSessionId !== targetSessionId) return;
    if (snapshotFollowupMode === appFollowupMode) {
      followupModeSyncKeyRef.current = `${targetSessionId}:${appFollowupMode}:synced`;
      return;
    }
    const syncKey = `${targetSessionId}:${appFollowupMode}:${snapshotRevision}`;
    if (followupModeSyncKeyRef.current === syncKey) return;
    followupModeSyncKeyRef.current = syncKey;
    // 交互行为的用户事实源是 app 设置页；v4 投影 followupMode 只是
    // CLI/runtime 同步结果。这里把设置变更补发成既有 setFollowupMode 命令，
    // 避免 composer 再暴露一个同义“追加模式”入口造成上下游分叉。
    void configCommandBarrier.enqueue(() =>
      dispatchConfigCas("setFollowupMode", { mode: appFollowupMode }),
    );
  }, [
    appFollowupMode,
    configCommandBarrier,
    dispatchConfigCas,
    prewarmSessionId,
    sessionId,
    snapshotFollowupMode,
    snapshotRevision,
    snapshotSessionId,
  ]);

  const modelSelectionFlightsRef = useRef(new Map<string, symbol>());

  const [, refreshModelSelectionPending] = useState(0);

  const modelSelectionOwnerKey = JSON.stringify([workspaceKey, sessionId]);

  const modelSelectionPending = modelSelectionFlightsRef.current.has(modelSelectionOwnerKey);

  const modelSelectionOwnerRef = useRef({
    key: modelSelectionOwnerKey,
    confirm: handleDraftSelectModel,
  });

  modelSelectionOwnerRef.current = { key: modelSelectionOwnerKey, confirm: handleDraftSelectModel };

  const handleSelectModel = useCallback(
    async (
      modelProvider: string,
      model: string,
      sourceModel: ModelSelectionSource | null,
      reasoningLevel?: string,
      serviceTier?: "default" | "priority",
    ) => {
      const resolvedProvider =
        modelProvider || draftConfigRef.current.provider || sourceModel?.provider || "";
      const currentSelection = draftConfigRef.current.modelSelection;
      const sameModel =
        currentSelection?.providerId === resolvedProvider && currentSelection.modelId === model;
      const requestedTier =
        serviceTier ?? (sameModel ? currentSelection.options?.serviceTier : undefined);
      const selectedTier = requestedTier === "priority" ? requestedTier : undefined;
      const nextReasoning =
        reasoningLevel ?? (selectedTier ? currentSelection?.options?.reasoningLevel : undefined);
      if (!sessionId) {
        handleDraftSelectModel(resolvedProvider, model, nextReasoning, selectedTier);
        return;
      }
      if (modelSelectionFlightsRef.current.has(modelSelectionOwnerKey)) return;
      const targetSessionId = sessionId;
      const selection = nextReasoning
        ? {
            providerId: resolvedProvider,
            modelId: model,
            options: {
              reasoningLevel: nextReasoning,
              ...(selectedTier ? { serviceTier: selectedTier } : {}),
            },
          }
        : modelSelectionDisplayView
          ? completeNewModelSelection(modelSelectionDisplayView, {
              providerId: resolvedProvider,
              modelId: model,
            })
          : undefined;
      if (!selection?.options?.reasoningLevel) {
        toast(intl.formatMessage({ id: "chat.toolbar.connection.switchFailed" }));
        return;
      }
      // Bug 原因：面板共用 pending 会阻塞 B；按会话和请求归属，返回 A 仍保留门禁。
      const flight = Symbol();
      modelSelectionFlightsRef.current.set(modelSelectionOwnerKey, flight);
      refreshModelSelectionPending((value) => value + 1);
      try {
        // Bug 原因：只改 Composer 草稿，飞书仍读取旧 Session。配置命令与发送共用
        // 顺序屏障；成功才确认草稿，不能把 UI 展示变化当成会话已生效。
        const ack = await configCommandBarrier.enqueue(() =>
          dispatchConfigCas(
            "switchModelConfig",
            {
              provider: selection.providerId,
              model: selection.modelId,
              thought: selection.options!.reasoningLevel,
              ...(serviceTier ? { serviceTier } : {}),
            },
            { targetSessionId },
          ),
        );
        if (ack?.status !== "accepted" && ack?.status !== "noop" && ack?.status !== "duplicate")
          throw new Error(`switchModelConfig: ${ack?.status ?? "missing-ack"}`);
        logger.debug("[pane] 会话模型配置回执", {
          targetSessionId,
          status: ack.status,
          currentOwner: modelSelectionOwnerRef.current.key === modelSelectionOwnerKey,
          thought: selection.options.reasoningLevel,
        });
        if (modelSelectionOwnerRef.current.key !== modelSelectionOwnerKey) return;
        // 返回原会话后使用当前草稿入口；旧闭包绑定的页面 scope 已失效。
        modelSelectionOwnerRef.current.confirm(
          selection.providerId,
          selection.modelId,
          selection.options.reasoningLevel,
          selection.options.serviceTier,
        );
        showModelChangeNotice(sourceModel, {
          provider: selection.providerId,
          model: selection.modelId,
        });
      } catch (error) {
        logger.warn("[pane] 会话模型切换失败，保留旧选择", {
          targetSessionId,
          error: String(error),
        });
        if (modelSelectionOwnerRef.current.key === modelSelectionOwnerKey)
          toast(intl.formatMessage({ id: "chat.toolbar.connection.switchFailed" }));
      } finally {
        // 旧回执只能释放自己的请求，不能解除另一个会话的 pending。
        if (modelSelectionFlightsRef.current.get(modelSelectionOwnerKey) === flight) {
          modelSelectionFlightsRef.current.delete(modelSelectionOwnerKey);
          refreshModelSelectionPending((value) => value + 1);
        }
      }
    },
    [
      configCommandBarrier,
      dispatchConfigCas,
      draftConfigRef,
      handleDraftSelectModel,
      intl,
      modelSelectionDisplayView,
      modelSelectionOwnerKey,
      sessionId,
      showModelChangeNotice,
    ],
  );

  const handleSelectThought = useCallback(
    async (thought: string, modelContext: { provider: string; model: string }) => {
      if (!sessionId) {
        handleDraftSelectThought(thought);
        return;
      }
      // 原因：仅改草稿会让飞书继续读取旧 Session 档位。复用完整选模命令，
      // ACK 成功才确认草稿；命令不改写运行轮或已接纳队列的冻结选择。
      await handleSelectModel(modelContext.provider, modelContext.model, modelContext, thought);
    },
    [handleDraftSelectThought, handleSelectModel, sessionId],
  );

  const handleRecoverCustomModelSelection = useCallback(
    async (value: string, sourceModel: ModelSelectionSource | null) => {
      const decoded = decodeCustomModelValue(value);
      if (!decoded?.providerId) {
        return;
      }
      const displayProvider = provider ?? LING_AGENT_PROVIDER;
      let modelValue = value;
      if (!decoded.modelName) {
        const fallbackModel =
          modelSelectionView?.providers.find(
            (candidate) => candidate.providerId === decoded.providerId,
          )?.models[0]?.modelId ?? (modelSelectionView ? null : undefined);
        if (!fallbackModel) {
          logger.warn("[pane] custom provider 恢复跳过：provider 没有可用模型", {
            customProviderId: decoded.providerId,
            workspacePath,
          });
          return;
        }
        modelValue = encodeCustomModelValue(decoded.providerId, fallbackModel);
      }
      const modelSelection = parseModelPickerValue(modelValue);
      // Bug 原因：configOptions error 的 custom provider 选择绕过普通 onSelectModel；
      // 已绑定任务仍复用同一提示入口，草稿态由入口统一静默。
      showModelChangeNotice(sourceModel, {
        provider: modelSelection.providerId,
        model: modelSelection.modelId,
      });
      const store = useLingSessionStore.getState();
      store.setModelSelectionResolution(
        workspacePath,
        {
          selectedSupplierKey: buildCustomSupplierKey(decoded.providerId),
          isGhostSupplier: false,
          supplierMismatchReason: null,
        },
        workspaceIdentity,
      );
      store.setConfigOptionsStatus(workspacePath, "loading", workspaceIdentity);
      logger.info("[pane] configOptions error custom provider recovery start", {
        modelId: modelSelection.modelId,
        providerId: modelSelection.providerId,
        workspaceIdentity: workspaceIdentity ?? null,
        workspacePath,
      });

      try {
        await lingTaskService.restartWorkspaceProcess({
          workspacePath,
          workspaceIdentity,
          provider: displayProvider,
          bumpRuntimeEpoch: true,
        });

        const prepareResult = await prepareWorkspaceWithLingSessionService({
          workspacePath,
          workspaceIdentity,
          provider: displayProvider,
          lingSessionService,
        });
        handleDraftSelectModel(modelSelection.providerId, modelSelection.modelId);
        store.setConfigOptions(workspacePath, prepareResult.configOptions ?? [], workspaceIdentity);
        store.setConfigOptionsStatus(workspacePath, "ready", workspaceIdentity);
        store.setSlashCommands(workspacePath, prepareResult.slashCommands ?? [], workspaceIdentity);
        logger.info("[pane] configOptions error custom provider recovery done", {
          configOptionsCount: prepareResult.configOptions?.length ?? 0,
          modelId: modelSelection.modelId,
          providerId: modelSelection.providerId,
          workspacePath,
        });
      } catch (error) {
        store.setConfigOptionsStatus(workspacePath, "error", workspaceIdentity);
        logger.warn("[pane] configOptions error custom provider recovery failed", {
          error: error instanceof Error ? error.message : String(error),
          modelId: modelSelection.modelId,
          providerId: modelSelection.providerId,
          workspacePath,
        });
        throw error;
      }
    },
    [
      provider,
      handleDraftSelectModel,
      showModelChangeNotice,
      workspaceIdentity,
      workspacePath,
      lingSessionService,
      lingTaskService,
      modelSelectionView,
    ],
  );

  // 模式与模型一样属于下一次 Submission；选择时只更新 Composer。
  const handleSwitchMode = useCallback(
    (mode: string) => {
      handleDraftSwitchMode(mode);
    },
    [handleDraftSwitchMode],
  );

  // context usage 面板的压缩入口（命令文本 = "/compact"，复用 slash 解析路径）。
  const handleSendCompressionCommand = useCallback(
    (command: string) => {
      if (!sessionId) return;
      const parsed = parseVisibleSlashCommand(command);
      if (!parsed) return;
      const submission = createSubmissionFromComposer();
      if (!submission) return;
      void dispatchSlashCommand(
        parsed,
        sessionId,
        snapshotRef.current?.revision,
        undefined,
        undefined,
        submission,
      );
    },
    [createSubmissionFromComposer, dispatchSlashCommand, sessionId, snapshotRef],
  );
  return {
    modelSelectionPending,
    handleSelectModel,
    handleSelectThought,
    handleSwitchMode,
    handleRecoverCustomModelSelection,
    handleSendCompressionCommand,
  };
}
