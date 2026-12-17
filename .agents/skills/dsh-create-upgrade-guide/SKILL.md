---
name: dsh-create-upgrade-guide
description: LING 的命令、配置、持久化数据、SDK、协议或发布入口出现需要用户迁移的变化时，维护升级指南。
---

# 升级说明

先确认受影响的用户和具体操作。仅影响仓库内部且已同步更新所有调用方的变化可省略升级指南。

- 参考[模板](../dsh-doc-writing/templates/upgrade-guide.md)，在 `docs/upgrade-guide/v<version>/<item>/` 下维护 `guide.md` 和 `guide.zh.md`。版本取根 [package.json](../../../package.json) 的当前值，目录名简明描述变更。同一项已经存在时直接更新。
- 元数据保留 `kind: upgrade-guide` 和一句话的 `description`。一级标题下依次使用 `## Change`、`## Migration`，中文对应 `## 变更`、`## 迁移`。英文全文含元数据最多 500 词。
- 说明旧行为、新行为和影响范围。按顺序列出文件、键名、命令及验证方法。数据格式变更同时遵循[持久化审查](../../../docs/cookbook/reviewing-persistence-type-changes.md)。
- 更新并检查[双语配对](../../../docs/AGENTS.md)，运行 `pnpm run verify-upgrade-guides` 和 `pnpm run verify-md-links`。
