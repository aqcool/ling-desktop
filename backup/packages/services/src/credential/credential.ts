import { ServiceChannels } from "@ling/shared";
import { createServiceDescriptor } from "../descriptors.js";

/**
 * 凭据管理服务
 *
 * 提供 key-value 形式的凭据读写。
 * 实现端（host process）负责加密存储细节，
 * 消费端（renderer）只通过 RPC 调用，不指定存储位置；确认恢复后可展示备份回执。
 */
export interface ICredentialService {
  /** 只读检测整份容器；不把普通 IO 错误或单字段解密失败当作损坏。 */
  inspectStore(): Promise<{ status: "healthy" } | { status: "corrupt"; fingerprint: string }>;
  /** 用户明确确认后提交损坏指纹；在原锁内备份、核验并重建，旧指纹只返回 changed。 */
  recoverStore(
    fingerprint: string,
  ): Promise<{ status: "changed" } | { status: "recovered"; backupPath: string }>;
  load(key: string): Promise<string | null>;
  save(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

export const ICredentialService = createServiceDescriptor<ICredentialService>(
  ServiceChannels.Credential,
);

export function scopeCredentialServiceForRpc(
  service: ICredentialService,
  localDesktopRecovery: boolean,
): ICredentialService {
  const rejectRecovery = async (): Promise<never> => {
    throw Object.assign(
      new Error("Credential store recovery is only available from local Desktop"),
      {
        kind: "feature_disabled" as const,
      },
    );
  };
  // 桌面配置由 Window Host 读写，普通凭据 RPC（含本机）不能绕过密钥掩码。
  // 纵深防御：非本地 Desktop RPC 禁止读写宿主内部保留凭据前缀，防止手机端越权读取订阅令牌或远程密钥。
  const assertAllowedRpcKey = (key: string) => {
    if (
      // 旧安装的令牌可能仍在凭据文件中，通用 RPC 不得读取、覆盖或删除。
      key === "lingjwttoken" ||
      key.startsWith("oauth:") ||
      key.trim().startsWith("ling:plugin:") ||
      (!localDesktopRecovery &&
        (key.startsWith("ling:iroh:") || key.startsWith("subscription-oauth:")))
    ) {
      throw Object.assign(new Error("Access to internal host credentials is restricted"), {
        kind: "feature_disabled" as const,
      });
    }
  };
  // clientMode 和可自领的 host ticket 都不是恢复授权。所有 RPC 默认只读写，
  // 唯一本机 Desktop MessagePort 发布点显式放行，避免新网络入口漏设限制。
  return {
    load: async (key: string) => {
      assertAllowedRpcKey(key);
      return service.load(key);
    },
    save: async (key: string, value: string) => {
      assertAllowedRpcKey(key);
      return service.save(key, value);
    },
    delete: async (key: string) => {
      assertAllowedRpcKey(key);
      return service.delete(key);
    },
    inspectStore: localDesktopRecovery ? service.inspectStore.bind(service) : rejectRecovery,
    recoverStore: localDesktopRecovery ? service.recoverStore.bind(service) : rejectRecovery,
  };
}
