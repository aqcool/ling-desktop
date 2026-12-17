import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    setupFiles: ["./vitest.setup.ts"],
    silent: "passed-only",
    // 修复原因：全量单测并发跑 Git、zip、Electron 模块导入时，默认 5s 超时在低配或高负载机器上
    // 容易被提前打穿（spawn git 子进程、模块 import 变慢 → flaky 超时）；中断后的文件句柄清理在
    // Windows 上还会触发 EPERM/ENOTEMPTY。此前只给 Windows 放宽，但 macOS/Linux 低配机同样会因
    // 内存抖动（swap thrashing）拖慢 spawn，故统一降低并发并放宽超时。
    hookTimeout: 30_000,
    maxWorkers: 4,
    testTimeout: 30_000,
    // 工程测试使用明确清单；不再发现 App 业务单测。真实子进程测试串行运行。
    projects: [
      {
        extends: true,
        test: {
          name: "engineering",
          include: [
            "apps/desktop/test/*.test.ts",
            "packages/server/test/tsupConfig.test.ts",
            "packages/ling-server-cli/test/*.test.ts",
          ],
          exclude: ["**/*.node.test.ts"],
          pool: "forks",
          fileParallelism: false,
          maxWorkers: 1,
        },
      },
    ],
  },
});
