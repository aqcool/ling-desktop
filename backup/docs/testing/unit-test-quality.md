# App 单测退役规格

## 决定与范围

2026-10-26：App 全链路不再维护独立业务单测。删除桌面、UI、services、共享协议、
Web、Provider、RPC、Client、Server 和 Source Server 中的业务 test/spec 文件，
包括源码旁未注册测试和模块 contract.test.ts。此次按归属退役，不逐项宣称测试没有价值。
产品运行时代码与产品行为不变。

保留 Runtime、Server CLI 打包、桌面 E2E、
浏览器验收、Android 设备验收，以及构建、发布、架构、数据库 schema、E2E 工具等工程测试。
工程测试按被测对象判断，不能因为它位于 apps/desktop/test 就删除。
工程 Vitest 文件使用显式清单注册，禁止重新使用 packages/\*/test 的业务单测通配符。

## 执行入口

- `pnpm test:engineering <文件>` 使用根 vitest.config.ts 的 engineering 项目。覆盖桌面工程、Server 构建和 Server CLI 打包，独立 Node 测试不由 Vitest 收集。
- `pnpm test:scripts` 运行 Pi 构建回归。`pnpm verify:pre-push` 顺序运行 Lint 与脚本回归。
- Runtime、Session Control 和桌面 Agent 崩溃诊断沿用独立入口，按各包的 package.json 和实际文件选取。
- App 行为改动先更新 spec，再用 E2E、浏览器验收或可重复的运行时场景验证。交互改动先维护 E2E。工程工具、CLI 和 Runtime 改动先补回归测试。
- 清理夹具、依赖和配置前核对保留消费者、构建资源和包导出。执行 typecheck、lint 及对应回归，未收集或跳过的检查不能计为通过。

构建与资源清理场景见[验收说明](build-cleanup.md)。
