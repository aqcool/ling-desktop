import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const desktopPackageJsonPath = resolve(import.meta.dirname, "../package.json");
const desktopPackageJson = JSON.parse(readFileSync(desktopPackageJsonPath, "utf8")) as {
  scripts: Record<string, string | undefined>;
};

const generatedWatchBlacklist = [
  "mock-cdn/**",
  "bundled-agents/**",
  ".e2e-cache/**",
  ".e2e-artifacts/**",
  ".e2e-home-*/**",
  "dist-cua-helper/**",
];
const workspaceWatchRoots = [
  "src",
  "../../packages/services/src",
  "../../packages/server/src",
  "../../packages/shared/src",
  "../../packages/rpc/src",
  "../../packages/client/src",
  "../../packages/provider/src",
  "../../packages/provider-node/src",
];

describe("desktop dev tsup watcher", () => {
  it("桌面开发入口排除生成目录", () => {
    const script = desktopPackageJson.scripts["dev:runtime"];
    expect(script).toBeDefined();
    expect(script).toContain("tsup --watch src");

    for (const path of workspaceWatchRoots.slice(1)) {
      expect(script).toContain(`--watch ${path}`);
    }

    for (const path of generatedWatchBlacklist) {
      expect(script).toContain(`--ignore-watch '${path}'`);
    }
  });

  it("黑名单 glob 必须保留在 shell 引号内", () => {
    const script = desktopPackageJson.scripts["dev:runtime"] ?? "";
    expect(script).not.toMatch(
      /--ignore-watch (?:mock-cdn|bundled-agents|\.e2e|dist-cua-helper)\/\*/u,
    );
  });
});
