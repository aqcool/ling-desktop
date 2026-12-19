---
name: dsh-client-ui-ux
description: 设计、实现或评审 LING 桌面端与 Web 共用的界面，检查视觉一致性、交互反馈、无障碍、国际化和平台适配。
---

# LING 界面开发

<a id="required-review-loop"></a>
## 工作流程

先明确用户要完成的操作和本次视觉目标。在整页或完整弹窗中检查入口是否容易找到、主要操作是否清楚、操作结果是否可见。局部调整时对照相邻控件和其他页面的同类交互。

<a id="minimum-checks-for-affected-ui"></a>
### 实际界面验证

- 在真实页面完成主要操作，覆盖相关的空状态、加载、成功、失败和重试。进度和结果与实际状态一致，等待时给出反馈，失败时说明影响和可恢复的操作。
- 检查窗口缩放、长文本、中英文、明暗主题和减少动态效果。对照整页检查同类控件，留意文字挤压换行、内容重叠和重复描边。
- 键盘可完成操作，图标按钮有可访问名称。弹窗关闭后恢复焦点，滚动、切换工作区和窗口变化保留应有的草稿、选中项和滚动位置。
- 修改共享组件时复核不同页面的使用场景。涉及标题栏、拖拽、快捷键、原生菜单或系统窗口控件时，用 Electron 验证。报告未验证的平台或状态。

<a id="select-the-rule-owners"></a>
## 相关实现

- 优先复用 [ui-components 共用组件](../../../packages/client/ui-components/src/client/index.ts)。基础控件采用 shadcn/ui。同类控件通过已有变体统一尺寸和状态。定制布局和业务规则留在功能模块，多处复用时只提取通用部分。
- 通用操作图标使用 Lucide，品牌和供应商使用各自的标识。简单过渡用 Tailwind，连续动画用 Motion。启用减少动态效果时保留清晰的静态反馈。
- 按需查阅[间距](references/spacing.md)、[对齐](references/alignment.md)、[图标](references/icons.md)、[窄窗口和触摸交互](../dsh-responsive-ui/SKILL.md)和[错误提示](../dsh-error-handling/SKILL.md#localized-actionable-visible-reports)。产品文案遵循[本地化规则](../../../packages/client/AGENTS.md#styling-and-localization)。

<a id="visual-foundation"></a>
## 视觉与主题

全客户端采用 shadcn/ui 官方 Neutral 默认视觉，包括颜色、字体、圆角、边框、阴影、控件变体及状态。设置项按行排列，用 Separator 或默认边框分组。保持品牌及供应商自身标识。直接使用 shadcn/ui 控件的 `variant` 和 `size`，业务类名用于布局及必要的状态反馈。普通描边使用标准边框尺度，正文和标题使用 Tailwind 排版类。

所有自研界面统一使用 Tailwind CSS v4，样式随组件写在类名中。修改现有界面时将涉及的样式迁入组件，不新增 CSS Modules 或独立业务样式表。

[主题入口](../../../packages/client/ui-theme/src/styles/tailwind.css)定义 shadcn/ui 官方默认主题及其语义类。使用 `bg-background`、`text-foreground`、`border-border` 等表达用途，不硬编码颜色。改动共享令牌前查清消费者，保持明暗主题下的文字对比度、焦点和禁用状态清晰。详见 [Web 样式](../../../docs/web-styling.zh.md)。

<a id="component-geometry"></a>
## 组件布局

用 Tailwind 的 Flex 或 Grid 布局处理对齐、溢出和缩放。检查图标、文本基线、内外间距、点击范围及相邻轮廓。悬停、加载和选中状态变化时避免控件移位。对照[圆角参考](../../../docs/ui-radius.md)判断共享令牌的影响。

<a id="maintain-one-owner-per-rule"></a>
## 维护范围

交互行为和无障碍语义由组件负责，布局由所在界面负责。按影响范围修改组件或主题，避免在各处复制同一规则。

<a id="design-review-escalation"></a>
## 设计取舍

当改动会改变已有操作、丢失内容或引入平台差异时，用实际页面说明影响。涉及尚未确定的产品取舍时先向用户说明选项。
