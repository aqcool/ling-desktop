import { defineConfig } from "vitest/config";

// 共享运行时保留独立测试入口，仓库根的 Vitest 只纳入工程门禁。
export default defineConfig({
  resolve: { conditions: ["ling-source", "module", "node", "development"] },
  ssr: { resolve: { conditions: ["ling-source", "module", "node", "development"] } },
  test: { include: ["test/**/*.test.ts", "tests/**/*.test.ts", "*/tests/**/*.test.ts"] },
});
