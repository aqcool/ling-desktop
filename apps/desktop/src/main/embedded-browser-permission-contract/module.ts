/** 只登记现有入口；实现位置与调用链保持不变。 */
export const embeddedBrowserPermissionModule = {
  id: "embedded-browser-permission",
  requires: ["desktop", "shared"],
  provides: ["embedded-browser-permission"],
  publicEntrypoints: [
    "apps/desktop/src/main/embeddedBrowserPermissionPolicy.ts",
    "apps/desktop/src/main/embedded-browser-permission-contract/contract.ts",
  ],
} as const;
