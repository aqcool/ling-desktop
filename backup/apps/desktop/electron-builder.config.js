import { existsSync } from "node:fs";
import rootPackage from "../../package.json" with { type: "json" };
import { resolveDesktopProductIdentity } from "./scripts/desktop-product-identity.mjs";
import { getTargetPlatform } from "./scripts/target-platform.mjs";

const releaseDir = `releases/${rootPackage.version}`;
const targetPlatform = getTargetPlatform();
const productIdentity = resolveDesktopProductIdentity(process.env);
/** @type {import("electron-builder").Configuration} */
export default {
  appId: productIdentity.appId,
  productName: productIdentity.productName,
  directories: {
    buildResources: "build",
    output: "dist",
  },
  files: ["package.json", "out/**/*", "!**/*.map", "!**/*.tsbuildinfo", "!out/e2e/**"],
  asar: true,
  asarUnpack: ["**/*.node", "**/node-pty/**"],
  npmRebuild: false,
  extraResources: [
    ...(existsSync(new URL(`./mock-cdn/${releaseDir}/source-server-release.json`, import.meta.url))
      ? [
          {
            from: `mock-cdn/${releaseDir}`,
            to: `remote-assets/${releaseDir}`,
            filter: ["source-server-release.json", "ling-server-*.tar.gz"],
          },
        ]
      : []),
    { from: "build/application-icons", to: "application-icons" },
    {
      from: "build/icon.png",
      to: "icon.png",
    },
    {
      from: "build/icon_windows.png",
      to: "icon_windows.png",
    },
    ...(targetPlatform.os === "linux"
      ? [{ from: "build/icons/512x512.png", to: "icon_512x512.png" }]
      : []),
    ...(targetPlatform.os === "win32" ? [{ from: "build/icon.ico", to: "tray_icon.ico" }] : []),
    {
      from: `bundled-agents/${targetPlatform.key}/pi`,
      to: "pi",
      filter: ["**/*", "!**/*.map"],
    },
  ],
  protocols: [
    {
      name: productIdentity.productName,
      schemes: ["ling"],
    },
  ],
  mac: {
    category: "public.app-category.developer-tools",
    icon: "build/icon.icns",
    target: ["dmg", "zip"],
    hardenedRuntime: true,
    entitlements: "build/entitlements.mac.plist",
    entitlementsInherit: "build/entitlements.mac.plist",
    extendInfo: {
      NSAppleEventsUsageDescription: `${productIdentity.productName} needs Apple Events access to coordinate local workflows with user-approved desktop apps.`,
      NSBluetoothAlwaysUsageDescription: `${productIdentity.productName} needs Bluetooth access to list nearby devices when a website in the embedded browser requests one.`,
      NSMicrophoneUsageDescription: `${productIdentity.productName} needs microphone access for voice input.`,
    },
  },
  win: {
    icon: "build/icon.ico",
    target: ["nsis"],
  },
  nsis: {
    oneClick: false,
    allowToChangeInstallationDirectory: true,
  },
  linux: {
    icon: "build/icons",
    category: "Development",
    target: ["AppImage", "deb"],
  },
};
