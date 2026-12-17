# Pre-push Hook

Husky 的 `.husky/pre-push` 清理 Git 注入的本地仓库环境变量，使用当前 PATH 中的 Node 和 pnpm 执行 `pnpm verify:pre-push`。

```text
Git push → pnpm lint → pnpm test:scripts
```

任一步失败都会阻止推送。工程 Vitest 通过 `pnpm test:engineering <文件>` 单独运行，范围见[测试规格](unit-test-quality.md)。未运行的检查不能计为通过。
