# Web UI 样式参考

[English](web-styling.md) | 中文

本文规定浏览器客户端包的样式职责归属与组件规则。当前 token 值位于 [`packages/client/ui-theme/src/styles/`](../packages/client/ui-theme/src/styles/)；本文不重复这份由源码生成的清单。

## 职责归属

[`ui-theme`](../packages/client/ui-theme/README.zh.md) 维护 shadcn/ui Neutral 默认主题、Tailwind 入口和用户主题偏好。[`ui-layout`](../packages/client/ui-layout/README.zh.md) 应用当前主题。

[Tailwind CSS v4 入口](../packages/client/ui-theme/src/styles/tailwind.css)是唯一的应用样式文件，随 Web 入口加载并先于插件激活。它将主题令牌映射为语义类，同时维护共享文档和窗口拖拽规则。组件直接使用 `bg-background`、`text-foreground`、`border-border` 等类名。共享颜色、排版、层级和动效由 `ui-theme` 维护。

[包级样式隔离](../packages/client/ui-renderer/README.zh.md#package-style-isolation)按需开启：它限制所选包的选择器，不限制全局主题或其依赖包的样式。只有准备开启的包，才需要适配依赖 slot 根以外祖先的规则。

<a id="component-rules"></a>
## 组件规则

- 重新设计控件样式之前先复用控件：[ui-components 组件目录](../packages/client/ui-components/README.zh.md#component-catalog)是唯一跨功能包的通道，有意的视觉差异应作为那里的一个 prop，而不是另起一份拷贝（[参考](../packages/client/ui-components/README.zh.md)）。
- 所有自研界面统一使用 Tailwind。修改现有界面时将涉及的样式迁入组件类名，不新增 CSS Modules 或独立业务样式表。
- 使用 shadcn/ui 语义类及 Tailwind 默认色阶表达状态。
- 使用跟随当前主题的语义类适配明暗配色。其他明暗差异（如图片、canvas 绘制和第三方库主题）在 JavaScript 中处理：组件读取全局标准 prop [`useTheme`](subsystems/slots.zh.md#framework-provided-hooks)，apply 层读取 `ctx.theme.getTheme()` 与 `theme/change`。分支只判断 `active.colorScheme`（`'light'` 或 `'dark'`），不判断可能为 `system` 的 `preference`，也不判断主题 id。功能插件不读写 `body[data-ds-dark-theme]` 或 `html[data-ds-theme-source]`；hygiene 检查组中的 [`verify-theme-attributes`](../scripts/verify-theme-attributes.ts) 拒绝 `ui-*` 与实验性 Client 插件的样式表和脚本中出现这两个名称。
- 字体大小必须与行高配对；已有角色匹配时使用主题排版变量。
- 当组件约定要求保留列结构时，源码文本、终端输出和 diff 行不得换行；使用共享滚动条样式，不得定义组件专用滚动条选择器。
- 呈现规则使用 Tailwind 工具类。React 内联样式可以传递组件局部自定义属性值，但不得编码主题分支。
- 选择器最右侧的复合选择器用 class、id、属性或标签名作键，不靠 `:not()`、`:empty` 或 `:has()` 匹配；`:has()` 只写在被设置样式的元素上。[`verify-css-selectors`](../scripts/verify-css-selectors.ts) 执行这条[带键选择器规则](defensive-patterns/client-components.zh.md#keyed-selectors)。
- 插件样式表中的相对 `url()` 指向本包 `src/client/assets/` 中的文件，构建会将其改写为[包资源](../packages/client/AGENTS.md#dependency-declaration) URL。`data:`、`#fragment`、以 `/` 开头、带 scheme 的引用以及空 `url('')` 引用保持不变，带片段或查询串的相对文件引用会让构建失败，依赖包中的样式表不会被改写。
- 将 `:hover` 选择器放在 `@media (hover: hover)` 内，不依赖视口宽度。选中、展开、按下和键盘焦点样式保留在该条件之外。无 hover 时，操作保持可见或通过明确控件访问；打开纯悬停预览的指针事件处理忽略触摸。保留清晰可见的键盘焦点和减少动态效果行为。
- 圆角、边框和阴影使用 shadcn/ui 组件默认样式及 Tailwind 尺度。
- 下拉菜单和子菜单直接使用 shadcn/ui 的 DropdownMenu，候选列表使用 Command。数据驱动菜单通过 MenuNavigation 维护应用快捷键、焦点和条目，调用方直接渲染 shadcn 组件。保留默认组件变体和主题令牌。
- 浮层在上下两侧均放不下时，保留与锚点的横向对齐。先尝试窗口内的纵向范围，再尝试同时清除横向锚定的回退位置；每个候选位置均须保留窗口边距与顶栏间距。由 `anchor()` 计算的 inset 保持线性，不包 `max()` 或 `clamp()`：Chromium 在布局之后才叠加滚动补偿，被钳制的值会在触发器位于 sticky 或滚动容器中时逐渐偏离。窗口边距由不依赖 `anchor()` 的一侧 inset 以及 `position-try` 回退位置提供。

- DropdownMenu 和 Command 使用 shadcn/ui 的 popover 背景及前景语义令牌。
- 可点击文本使用语义前景色，保留明确的悬停与键盘焦点反馈。

<a id="input-capabilities"></a>
## 输入能力

`pointer` 与 `hover` 描述浏览器选定的主指针，`any-hover` 则考虑所有可用指针。三者都不检测物理键盘。

- `(pointer: coarse)` 用于依赖指针精度的呈现，例如适合触摸的控件和文本框尺寸。
- CSS 悬停效果保留在 `(hover: hover)` 下，使以触屏为主的布局无需悬停也能使用。
- JavaScript 悬停预览在接受 mouse 进入事件时使用 `(any-hover: hover)`，并忽略 touch 进入事件。因此，即使触屏仍是主指针，外接鼠标也能打开预览。如果通过 `any-hover` 启用全部 CSS 悬停样式，触摸产生的 `:hover` 状态也会应用这些样式。

混合输入设备上，鼠标预览可以出现，而基于主指针的 CSS 悬停样式保持关闭。键盘焦点和快捷键提示根据实际键盘交互显示，不依赖这些能力查询；共享行为见 [Menu 与输入方式](../packages/client/ui-components/README.zh.md#input-modality)。

<a id="corner-radii-and-settings-cards"></a>
## 圆角与设置卡片

圆角尺度、组件尺寸映射、正圆与胶囊例外、嵌套 hover，以及设置卡片的底色与描边统一由 [shadcn/ui 圆角参考](ui-radius.zh.md)定义。

## 审查组装后的设计

按 [UI review 基准](ui-design-review-cases.zh.md#review-baseline)，在[整页或整个弹窗](ui-design-review-cases.zh.md#whole-interface-review)中综合判断材质、字体、圆角、响应式行为、反馈和图案。统一比较这个范围内的所有区域与同角色元素；组件分别合规，组合后仍可能出现双描边、分组不一致或焦点被裁切。本规范与主题继续拥有样式规则。

## 变更系统

在所属 `ui-theme` 样式表中添加或修改共享 token，然后在功能包中使用其语义别名。公共样式约定发生变化时，更新所属包的参考文档。视觉行为遵循[测试策略](testing.zh.md)；已归档的样式系统设计记录 记录框架依据。
