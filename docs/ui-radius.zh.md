# shadcn/ui 圆角参考

[English](ui-radius.md) | 中文

<a id="scope"></a>
## 范围与依据

共享尺度来自 [Tailwind 主题入口](../packages/client/ui-theme/src/styles/tailwind.css)，基础半径为 `0.625rem`。

<a id="radius-scale"></a>
## 选择圆角

采用组件默认的 `rounded-sm`、`rounded-md`、`rounded-lg`、`rounded-xl` 等尺度。

<a id="shapes"></a>
## 复用组件与形状

头像、状态点等使用 `rounded-full`。

<a id="nested-hover"></a>
## 嵌套几何与 hover

内部操作沿用组件的默认圆角，贴边内容共享外层裁切。保持键盘焦点可见。

<a id="settings-cards"></a>
## 设置卡片材质

表单按行排列。需要独立卡片时使用 shadcn/ui Card 的默认材质。

<a id="verification"></a>
## 应用与验证

检查明暗主题、窗口宽度、相邻控件与焦点状态。
