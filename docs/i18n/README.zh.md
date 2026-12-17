# 双语文档

[English](README.md) | 中文

本页说明如何核对双语文档和更新翻译记录。

<a id="the-pairing-contract"></a>

## 配对约定

已有双语页面包含英文 `foo.md`、中文 `foo.zh.md` 和分节记录 `foo.i18n.yaml`。保持两侧的标题层级、列表、表格、代码块和语言切换链接对应。人工确认术语与含义，参考[翻译规则](translation-rules.zh.md)和[术语表](terminology.md)。

## 按需检查

`pnpm run verify-translation-pairing <文件>` 检查配对结构与分节记录。核对两种语言后，用 `pnpm run verify-translation-pairing --write <文件>` 更新记录。省略文件参数可检查全库。日常链接检查和 Git 钩子不要求翻译记录。

## 范围与排除

检查范围包含仓库说明、包 README 和 `docs/` 下的文档。[排除清单](../../scripts/translation-pairing.manifest.json)列出独立维护的文件。生成区块通过各自的生成脚本更新。

## 翻译工具

需要核对翻译提示词时，运行 `pnpm run verify-translation-prompt`。按需使用[翻译模板](translation-prompt.md)和[风格样例](style-samples.md)。
