---
name: dsh-client-ui-ux
description: 设计、实现或评审 LING 桌面端与 Web 共用的界面，检查真实应用中的交互、无障碍、国际化和平台适配。
---

# LING 界面开发

<a id="required-review-loop"></a>
## 工作流程

先明确用户要完成的操作和本次视觉目标。桌面与浏览器共用 [Web 入口](../../../apps/web/src/main.ts)，在[界面装配](../../../packages/bundle/web-app/cordis.patch.yml)中找到负责的插件、状态来源和交互。局部调整尽量复用组件，设计改版按用户确认的方向更新对应层级。

<a id="minimum-checks-for-affected-ui"></a>
### 实际界面验证

- 在真实页面完成主要操作，覆盖相关的空状态、加载、成功、失败和重试。检查窗口缩放、长文本、中英文、明暗主题以及焦点顺序。
- 键盘可完成操作，图标按钮有可访问名称。弹窗关闭后恢复焦点，滚动、切换工作区和窗口变化保留应有的草稿、选中项和滚动位置。
- 修改共享组件时复核不同页面的使用场景。涉及标题栏、拖拽、快捷键、原生菜单或系统窗口控件时，用 Electron 验证。报告未验证的平台或状态。

<a id="select-the-rule-owners"></a>
## 相关实现

- [客户端规则](../../../packages/client/AGENTS.md)说明插件、依赖、响应式状态和本地化的归属。[共用组件](../../../packages/client/ui-primitives/README.md)提供可复用的控件。
- 按需查阅[间距](references/spacing.md)、[对齐](references/alignment.md)、[图标](references/icons.md)与[窄窗口和触摸交互](../dsh-responsive-ui/SKILL.md)。错误提示说明失败影响和可恢复操作，参照[错误处理](../dsh-error-handling/SKILL.md#localized-actionable-visible-reports)。

<a id="visual-foundation"></a>
## 视觉与主题

配色、字体、间距和圆角遵从本次 LING 设计目标。跨页面共用的值放在主题层，局部样式留在组件的 CSS Modules。改动全局令牌前查清消费者，保留文字对比度、清晰的焦点和禁用状态。现有样式见 [Web 样式](../../../docs/web-styling.md)。

<a id="component-geometry"></a>
## 组件布局

用 CSS 布局处理对齐、溢出和缩放。检查图标、文本基线、内外间距、点击范围及相邻轮廓。悬停、加载和选中状态变化时避免控件移位。对照[圆角参考](../../../docs/ui-radius.md)判断共享令牌的影响。

<a id="maintain-one-owner-per-rule"></a>
## 维护范围

交互行为和无障碍语义由组件负责，布局由所在界面负责。按影响范围修改组件或主题，避免在各处复制同一规则。

<a id="design-review-escalation"></a>
## 设计取舍

当改动会改变已有操作、丢失内容或引入平台差异时，用实际页面说明影响。涉及尚未确定的产品取舍时先向用户说明选项。
