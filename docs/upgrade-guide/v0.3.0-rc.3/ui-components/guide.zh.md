---
kind: upgrade-guide
description: "客户端插件和自定义 Web 组合需要使用新包名 ui-components。"
---

# 共享界面组件包更名为 `ui-components`

[English](guide.md) | 中文

## 变更

共享界面组件包更名为 `@deepseek-ai/dsh-client-ui-components`。浏览器模块表不再注册 `@deepseek-ai/dsh-client-ui-primitives`。内置桌面端和 Web 端已使用新包名。

## 迁移

1. 外部插件需要修改 `package.json` 中的依赖名，同步更新导入、模块声明和构建外部依赖配置。客户端代码可使用 `import { UiButton } from '@deepseek-ai/dsh-client-ui-components/client'`。
2. 如果维护自定义 `cordis.yml` 或 `cordis.patch.yml`，将共享界面组件的条目 ID 及其引用从 `ui-primitives` 改为 `ui-components`，将该条目的 `name` 改为 `@deepseek-ai/dsh-client-ui-components`。
3. 安装依赖，重新构建插件并重启客户端。打开使用共享控件的页面，确认浏览器没有报告模块缺失。
