// 平台能力面收敛：设置页「插件管理」的薄服务接口。
//
// 背景：pluginManagementStore / usePluginUninstall 过去直接注入 ILingAgentService，
// UI 层因此散布 13 个 plugins/* 旧协议词的消费点。收敛为独立薄 service 后，UI 只依赖
// 本接口；plugins/* 词表的 host 侧消费点收拢到 pluginManagementService 一处（插件的
// 事实源在 ling-cli 进程，服务实现仍经 agent 协议往返——plugins 词表的收口归属
// 插件能力面自身的协议演进，不在会话 v4 词表范围内）。
// 注意与既有 IPluginsService（已 retired 的 marketplace pluginStore 通道）区分：
// 那套接口按 pluginName+marketplace 寻址且方法语义过时，不复用避免签名冲突。
import type { Event } from "@ling/rpc";
import type {
  LingPluginOperationProgressNotification,
  LingPluginsConfigureResult,
  LingPluginsCancelOperationResult,
  LingPluginsDescribeResult,
  LingPluginsInstallResult,
  LingPluginsListResult,
  LingPluginsMarketplaceMutationResult,
  LingPluginsOverviewResult,
  LingPluginsReferenceCatalogResult,
  LingPluginsRestoreBuiltinResult,
  LingPluginsSetEnabledResult,
  LingPluginsWorkspaceTrustResult,
  LingPluginsUninstallResult,
  LingPluginsValidateResult,
} from "@ling/shared";
import { ServiceChannels } from "@ling/shared";
import { createServiceDescriptor } from "../descriptors.js";
import type {
  LingAgentAddPluginMarketplaceParams,
  LingAgentConfigurePluginParams,
  LingAgentCancelPluginOperationParams,
  LingAgentDescribePluginParams,
  LingAgentInstallPluginParams,
  LingAgentPluginReferenceCatalogParams,
  LingAgentResolveSuggestedPluginReferenceParams,
  LingAgentResetPluginConfigParams,
  LingAgentPluginViewParams,
  LingAgentRemovePluginMarketplaceParams,
  LingAgentRestoreBuiltinPluginParams,
  LingAgentSetPluginEnabledParams,
  LingAgentSetWorkspacePluginTrustParams,
  LingAgentUninstallPluginParams,
  LingAgentUpdatePluginMarketplaceParams,
  LingAgentUpdatePluginParams,
  LingAgentValidatePluginParams,
} from "../ling-agent/lingAgentPluginParams.js";

export interface IPluginManagementService {
  listPlugins(params: LingAgentPluginViewParams): Promise<LingPluginsListResult>;
  /**
   * Plugin 对话引用 catalog：
   * 带 sessionId → session-owned 冻结 catalog；不带 → workspace 当前 catalog。
   * 实现路由到 workspace 级 agent client，不走插件管理独立进程。
   */
  getPluginReferenceCatalog(
    params: LingAgentPluginReferenceCatalogParams,
  ): Promise<LingPluginsReferenceCatalogResult>;
  resolveSuggestedPluginReference(
    params: LingAgentResolveSuggestedPluginReferenceParams,
  ): Promise<import("@ling/shared").LingPluginsResolveSuggestedReferenceResult>;
  onDynamicPluginOperationProgress(
    operationId: string,
  ): Event<LingPluginOperationProgressNotification>;
  getPluginsOverview(params: LingAgentPluginViewParams): Promise<LingPluginsOverviewResult>;
  addPluginMarketplace(
    params: LingAgentAddPluginMarketplaceParams,
  ): Promise<LingPluginsMarketplaceMutationResult>;
  removePluginMarketplace(
    params: LingAgentRemovePluginMarketplaceParams,
  ): Promise<LingPluginsMarketplaceMutationResult>;
  updatePluginMarketplace(
    params: LingAgentUpdatePluginMarketplaceParams,
  ): Promise<LingPluginsMarketplaceMutationResult>;
  installPlugin(params: LingAgentInstallPluginParams): Promise<LingPluginsInstallResult>;
  cancelPluginOperation(
    params: LingAgentCancelPluginOperationParams,
  ): Promise<LingPluginsCancelOperationResult>;
  uninstallPlugin(params: LingAgentUninstallPluginParams): Promise<LingPluginsUninstallResult>;
  updatePlugin(params: LingAgentUpdatePluginParams): Promise<LingPluginsInstallResult>;
  restoreBuiltinPlugin(
    params: LingAgentRestoreBuiltinPluginParams,
  ): Promise<LingPluginsRestoreBuiltinResult>;
  configurePlugin(params: LingAgentConfigurePluginParams): Promise<LingPluginsConfigureResult>;
  resetPluginConfig(
    params: LingAgentResetPluginConfigParams,
  ): Promise<LingPluginsConfigureResult>;
  validatePlugin(params: LingAgentValidatePluginParams): Promise<LingPluginsValidateResult>;
  describePlugin(params: LingAgentDescribePluginParams): Promise<LingPluginsDescribeResult>;
  setPluginEnabled(params: LingAgentSetPluginEnabledParams): Promise<LingPluginsSetEnabledResult>;
  /** 信任项目目录插件：只写目标 Host 的用户域记录，对之后新建的会话生效。 */
  setWorkspacePluginTrust(
    params: LingAgentSetWorkspacePluginTrustParams,
  ): Promise<LingPluginsWorkspaceTrustResult>;
}

export const IPluginManagementService = createServiceDescriptor<IPluginManagementService>(
  ServiceChannels.PluginManagement,
);
