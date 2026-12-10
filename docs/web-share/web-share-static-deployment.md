# Share 静态构建

从仓库根目录执行 `pnpm build:web-share`，产物位于 `packages/web-share/dist`。通过
`ZCODE_ENV=test|production` 选择构建时的 ZCode API 和 OAuth 环境。

静态站点验收覆盖以下路径。

- `/cn/share`、`/cn/share/callback`、`/share`、`/share/callback` 能打开页面。
- 中文和英文入口共用 SPA 与静态资源，资源路径使用 `/cn/share/assets/`。
- `/remote/v4` 由手机远控站点提供。
