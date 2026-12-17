---
name: dsh-translate-docs
description: 用户明确指定时批量翻译或核对 LING 的中英文文档，按段落保留已有译文。
disable-model-invocation: true
user-invocable: true
---

# 双语文档

用户明确调用本技能时使用以下流程。普通文档修改按[文档规则](../../../docs/AGENTS.md)同步对应内容。

1. 用 `pnpm run gen-translation-brief <文件>` 找到变化的段落。已有译文只更新受影响的内容。新增文档按[翻译规则](../../../docs/i18n/translation-rules.md)和[术语表](../../../docs/i18n/terminology.md)建立完整对照。
2. 保持标题结构、行数、锚点、命令、代码和行为条件一致，核对两种语言的相对链接和语言切换行。生成区域通过负责生成的脚本更新。
3. 用 `pnpm run verify-translation-pairing --write <文件>` 更新配对记录，再执行 `pnpm run verify-translation-pairing <文件>`。改名或删除时同步处理原文、译文和记录。
4. 报告有歧义的术语或无法核对的内容。
