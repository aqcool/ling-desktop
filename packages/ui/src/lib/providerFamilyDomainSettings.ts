import type { AppSettings } from "@ling/shared";

export function providerLogoutPatch() {
  return {
    // RPC 会省略 undefined，设置服务用空串表示显式清除旧域。
    providerFamilyDomain: "" as AppSettings["providerFamilyDomain"],
    providerFamilyDomainUpdatedAt: Date.now(),
    providerFamilyDomainMigrated: true,
  };
}
