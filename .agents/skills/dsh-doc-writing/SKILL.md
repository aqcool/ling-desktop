---
name: dsh-doc-writing
description: 编写或整理 LING 的 Markdown 文档、插件 README 和 CLI 随包文档，维护双语配对、引用及模板。
---

# LING 文档维护

## 确认内容归属

根据[文档规范](../../../docs/AGENTS.md)和[层级说明](references/structure-hierarchy.md)选择位置。先核对当前源码、包清单和实际命令，明确谁会使用文档、要完成什么任务、如何确认结果。区分已验证行为与尚未验证的条件。不要移动无关内容。

## 按需参考模板

按[元数据与链接](references/metadata-links-i18n.md)中的 `kind` 参考模板。通过包清单和入口导出判定是否可安装或挂载。

- 包目录用[分组](templates/package-group.md)，Cordis 插件用[插件](templates/package-reference.md)，普通模块用[库](templates/package-library.md)，声明 `dsh.bundle.patch` 的包用[组合包](templates/package-bundle.md)。
- 持久化记录分别采用[变更](templates/persistence-change.md)、[发布对照](templates/persistence-release.md)或[历史格式](templates/persistence-format.md)模板。用户需要迁移时按[升级模板](templates/upgrade-guide.md)补充步骤。
- 包文档示例见会话存储的 [English README](../../../packages/session/session-persistence-jsonl/README.md) 和[中文 README](../../../packages/session/session-persistence-jsonl/README.zh.md)。

<a id="voice-rules"></a>
## 写作

开头说明读者能够完成的任务。先交代用户操作、前提和结果，再写维护细节。保留限制、错误处理、时序与数据所有权。英文润色可查阅[技术英语](references/style.md#controlled-technical-english)，复核时按需参考[审查清单](references/review.md)。

## 配对与验证

1. 同步修改中英文，保持段落结构、锚点、代码和物理行数对应。改名或移除时同时处理配对记录与入站链接。生成部分由原脚本更新。
2. 修改 CLI 随包文档的收录范围时，在[文档清单](../../../scripts/published-docs.json)内维护两种语言相对 `docs/` 的路径。升级指南按目录自动收录。
3. 运行 `pnpm doc-sync` 检查链接和路径。需要维护配对记录时用 `pnpm run verify-translation-pairing --write <文件>` 更新，再去掉 `--write` 核验。
