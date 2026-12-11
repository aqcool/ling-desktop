import { describe, expect, it } from "vitest";
import {
  createDesktopProductionBuildPlan,
  resolveDesktopBuildCwd,
  resolveDesktopProductionCleanPaths,
} from "../scripts/run-production-build.mjs";

// Windows 上 normalize会把 /repo/ 前缀转成 E:\repo\，导致路径匹配失败
const isWindows = process.platform === "win32";

describe("createDesktopProductionBuildPlan", () => {
  it("应通过显式环境变量在各平台统一开启 production 构建", () => {
    const plan = createDesktopProductionBuildPlan({
      cwd: "/repo/apps/desktop",
      baseEnv: { PATH: "/usr/bin" },
    });

    expect(plan).toHaveLength(1);
    expect(plan[0]).toMatchObject({
      label: "desktop production bundles",
      parallel: [
        {
          command: "pnpm",
          args: ["exec", "tsup"],
          env: {
            PATH: "/usr/bin",
            NODE_ENV: "production",
          },
        },
        {
          command: "pnpm",
          args: ["exec", "vite", "build"],
          env: {
            PATH: "/usr/bin",
            NODE_ENV: "production",
          },
        },
      ],
    });
  });

  it("默认构建 cwd 应落在 desktop 包根目录，而不是 scripts 子目录", () => {
    expect(resolveDesktopBuildCwd()).toMatch(/packages[\\/]desktop$/);
  });

  (isWindows ? it.skip : it)("生产构建前应清理会进入 app.asar 的旧 out 产物但保留 metadata", () => {
    expect(resolveDesktopProductionCleanPaths("/repo/apps/desktop")).toEqual([
      "/repo/apps/desktop/out/main",
      "/repo/apps/desktop/out/host",
      "/repo/apps/desktop/out/preinstalled-tools",
      "/repo/apps/desktop/out/preload",
      "/repo/apps/desktop/out/renderer",
      "/repo/apps/desktop/out/plugin-sandbox",
      "/repo/apps/desktop/out/extension-host",
      "/repo/apps/desktop/out/.main-build-ready",
      "/repo/apps/desktop/out/.host-build-ready",
      "/repo/apps/desktop/out/.preload-build-ready",
      "/repo/apps/desktop/out/.extension-host-build-ready",
    ]);
  });
});
