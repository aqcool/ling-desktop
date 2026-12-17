import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { SERVER_HTTP_DEFINES, SERVER_HTTP_EXTERNAL_DEPENDENCIES } from "../tsup.config.js";

describe("server tsup config", () => {
  it("does not embed a separate model catalog", () => {
    expect(SERVER_HTTP_DEFINES).not.toHaveProperty("__LING_BUILTIN_PROVIDER_CONFIG_JSON__");
  });

  it("externalizes CommonJS multipart dependencies for the ESM HTTP dev bundle", () => {
    expect(SERVER_HTTP_EXTERNAL_DEPENDENCIES).toEqual(
      expect.arrayContaining([
        "axios",
        "form-data",
        "combined-stream",
        "proxy-from-env",
        "follow-redirects",
        "yazl",
        "node-forge",
        "yaml",
      ]),
    );
  });

  it("declares external runtime dependencies in the server package", () => {
    const packageJsonPath = resolve(import.meta.dirname, "../package.json");
    const packageJson = JSON.parse(readFileSync(packageJsonPath, "utf-8")) as {
      dependencies?: Record<string, string>;
    };

    // Bugfix: pnpm 不会把传递依赖暴露给 @ling/server；HTTP bundle 外置后必须从 server 自身解析。
    expect(Object.keys(packageJson.dependencies ?? {})).toEqual(
      expect.arrayContaining(SERVER_HTTP_EXTERNAL_DEPENDENCIES),
    );
  });
});

it("服务端开发直接启动 HTTP 构建，不加载已移除的原生构建脚本", () => {
  const { scripts } = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../package.json"), "utf8"),
  );
  expect(scripts.dev).toMatch(/^tsup --watch/);
  expect(scripts.dev).toContain("node dist/entry-http.js");
});
