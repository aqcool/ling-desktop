# Kokonut UI 工作台

## 范围

保留任务侧栏、会话与右侧工作区的顺序、尺寸约束和分隔线。新任务沿用本地化问候语，使用 Kokonut UI Background Paths 取代旧水印。输入区、消息、推理、工具、上下文与模型选择使用官方注册表组件的本地版本。设置、插件市场、标签、弹层与表单共享同一套明暗主题与焦点样式。继续使用单色 Kubai 图标。

## 接口与状态

- 从 packages/ui 的 shadcn 注册表安装组件。组件仅接收展示属性、原有事件处理器与 React 子节点，移除示例数据、播放计时器和演示请求。组件无服务访问权限。
- 会话行、工具结果、推理状态与上下文用量来自原有 Pi 会话投影。输入和选区由现有 Lexical 编辑器维护，提交、停止、排队、附件、模型和插件入口继续使用现有控制器。保留快捷键、焦点顺序和扩展插槽。
- 主题与语言沿用应用已有设置。装饰不可聚焦、不可拦截鼠标、不计入内容测量。减少动态效果时关闭非必要动画。窄屏不压缩操作区，标题沿用容器测量。

## 验收

1. 在中英文、明暗主题切换和左右分栏缩放时，标题不跳行，输入框与操作区不溢出。窄屏保留可用空间。
2. 新任务和已有会话均可输入、提交与切换模型。打开工具、推理、用量和插件面板时保留真实内容、键盘操作与折叠状态。关闭右栏后仍可继续输入。
3. 设置与市场沿用原导航、检索、安装及打开路径。通过桌面草稿标题布局、首发消息与插件入口场景验证，检查减少动态效果和窄屏布局。

## 全工作台组件替换

- 任务侧栏、命令中心、设置导航、插件市场、文件树和工作区标签共用 Kokonut UI 的操作、搜索、选中态、卡片与空状态。主会话和右栏之间始终只有一条分隔线。
- 共享按钮、表单、菜单、标签、对话框、提示和加载状态从现有公共入口更新。保留 Radix 与 cmdk 对焦点、键盘、选中项和门户定位的管理。控件沿用原有 ref、插槽、可访问名称与测试标识。通知生命周期由原有通知队列管理。
- 附件、排队消息、建议、待办、工具授权、命令输出和差异审查按真实数据展示。权限请求仍由 Pi 发起，展示组件不得新增审批、自动接受或模拟完成。终端输出、文件树虚拟滚动、差异渲染和语音采集仍由原控制器管理。
- 审批或提问隐藏编辑器时，队列作为独立面板显示，四角闭合，底部不预留与输入框重叠的空间。删除最后一项后连同外层占位一起移除。
- 验收时打开命令搜索并用键盘选择或退出，切换设置标签和开关，检查插件启动入口与文件列表。验证附件移除、队列操作、工具详情展开和关闭，检查通知关闭、暗色对比度和减少动态效果。禁用与加载状态不能重复触发提交。

## 补齐散落在业务页面的控件

- 桌面工作台统一使用 Command Button 的常规按钮与紧凑操作入口。列表行、工具条和图标按钮保留命中区、焦点、原生按钮语义、表单类型和触发事件。搜索、数值、文本、键帽和选项控件复用共享入口。文件选择、取色及平台弹出的原生选择器继续由浏览器处理。
- 推理档位使用 AI Model Selector 的等宽分段滑块，保留原生键盘与无障碍语义。画笔、设置和插件调节使用受控滑杆，系统取色器保留原生操作。
- 外观页的主题选择保留系统、深色、浅色三项和键盘导航，展示跟随当前偏好的图标。设置仍是唯一写入方。保存提示、用量指标、记忆列表和后台进度只读取已存在的状态。
- 会话滚动索引仍由虚拟列表决定可见轮次、摘要和跳转，保留 24px 命中区和左侧间距。计划、代码块、图片、回退预检、子任务、划选评论、拖入文件和状态胶囊由现有控制器提供内容。预览、复制、评论定位和点击撤销的行为保持不变。展示组件不得执行代码、读取文件、模拟进度或计时切换状态。
- 验收覆盖宽窄屏和明暗主题下的设置定位、键盘操作、首次发送、轮次导航和图片预览。检查减少动画模式、焦点环、图片原有键盘入口及拖放提示的鼠标穿透。

## 思考时间线与组件复核

用户消息和最终回复沿用会话列表的真实消息槽。AI Reasoning 负责两者之间的完整过程。标题、步骤、连接线、来源、实时计时和收起交互必须出现在实际会话中。只有图标、容器或样式的组件只记为局部适配，逐项对照官方组件及其业务调用方，记录尚未覆盖的能力。

```text
Pi 会话事件 → 现有会话行投影 → 可见行过滤 → 按原始顺序分段
                                           ├─ 思考与相邻查阅 → AI Reasoning
                                           └─ 其他工具、审批、正文 → 原有独立操作
流式追加 → 同一行更新 → 正文或边界出现 → 停止计时 → 900 ms 后收起 → 可手动展开
历史恢复 → 已完成标题 → 按需展开，不播放历史步骤
```

- 展示层只读取可见的思考、搜索与读取行。相同 rowId 追加不新增节点，保留多工具并发状态、原有查阅详情和文本选择。不得跨用户输入、分段、审批、插件或正文拼接。纯工具组保持原操作。仅有一段思考与查阅时不再外套另一层工作历史折叠。
- 流式时显示双色星光、扫光、秒计时和当前节点的轨道。时间来自行时间戳和真实耗时。停止、切出或卸载后停止刷新。已结束的历史缺少时间就省略秒数。手动操作优先于自动收起。关闭动态效果时保留文字、状态与可操作性。
- 来源仅取成功的网络查阅结果中的明确链接，限制为 HTTP(S)，排除凭据、重复和无效地址。文件正文、搜索词和普通工具输出不生成链接。公开分享只使用已脱敏的可见行。禁止播放演示问题、伪造查询或执行示例代码。
- 验收覆盖 Pi 首轮思考与真实 read、后续回复、展开与收起，以及中英文宽窄屏的逐步追加、并行查阅、来源过滤、中断、历史、减少动画和禁止重复加载提示。
- AI Chat 的用户气泡、助手回复与流式指示共用一套展示组件。只对新回复入场，保留 Markdown、插件插槽、选区与虚拟列表所有权。上下文面板按真实窗口用量绘制分段，分项显示占比，缺失时不推断压缩阈值。子任务共用同一时间轴，各行按起止时间显示相对位置和时长，缺少时间戳时只保留可确认的状态。计划只统计已有勾选项，不推测执行进度。

## 组件与官方演示

[42 项逐项复核](./kokonut-component-review.md)记录每个组件的真实调用位置、验收范围和与上游的差异。

以下链接指向上游演示。桌面端按现有分栏、真实数据与交互约束适配，保留应用的主题与语言设置。

- 新任务与模型　[Background Paths](https://kokonutui.com/docs/backgrounds/background-paths)、[AI Composer](https://kokonutui.com/docs/ai/ai-composer)、[AI Model Selector](https://kokonutui.com/docs/ai/ai-model-selector)、[AI Context Meter](https://kokonutui.com/docs/ai/ai-context-meter)、[AI Voice](https://kokonutui.com/docs/ai/ai-voice)
- 对话与输入　[AI Chat](https://kokonutui.com/docs/ai/ai-chat)、[AI Text Loading](https://kokonutui.com/docs/ai/ai-text-loading)、[AI Reasoning](https://kokonutui.com/docs/ai/ai-reasoning)、[AI Attachment](https://kokonutui.com/docs/ai/ai-attachment)、[AI Message Queue](https://kokonutui.com/docs/ai/ai-message-queue)、[AI Suggestions](https://kokonutui.com/docs/ai/ai-suggestions)
- 工具与工作区　[AI Tool Calls](https://kokonutui.com/docs/ai/ai-tool-calls)、[AI Tool Approval](https://kokonutui.com/docs/ai/ai-tool-approval)、[AI Terminal](https://kokonutui.com/docs/ai/ai-terminal)、[AI Todo](https://kokonutui.com/docs/ai/ai-todo)、[AI File Tree](https://kokonutui.com/docs/ai/ai-file-tree)、[AI Diff Review](https://kokonutui.com/docs/ai/ai-diff-review)
- 导航与操作　[Command Palette](https://kokonutui.com/docs/navigation/action-search-bar)、[Command Button](https://kokonutui.com/docs/buttons/command-button)、[Swipe Tabs](https://kokonutui.com/docs/navigation/smooth-tab)、[Tool Dock](https://kokonutui.com/docs/navigation/toolbar)、[Morph Popover](https://kokonutui.com/docs/buttons/morph-popover)
- 插件与反馈　[Widget Grid](https://kokonutui.com/docs/cards/bento-grid)、[Empty State](https://kokonutui.com/docs/feedback/empty-state)、[Loader](https://kokonutui.com/docs/inputs/loader)、[Inline Alert](https://kokonutui.com/docs/feedback/inline-alert)、[Promise Toast](https://kokonutui.com/docs/feedback/promise-toast)、[Helpful Rating](https://kokonutui.com/docs/feedback/helpful-rating)
- 会话导航与状态　[Scroll Index](https://kokonutui.com/docs/navigation/scroll-index)、[Status Island](https://kokonutui.com/docs/navigation/status-island)、[AI Agent Lanes](https://kokonutui.com/docs/ai/ai-agent-lanes)、[AI Plan](https://kokonutui.com/docs/ai/ai-plan)、[AI Checkpoint](https://kokonutui.com/docs/ai/ai-checkpoint)
- 文件与选区　[AI Code Run](https://kokonutui.com/docs/ai/ai-code-run)、[AI Upload](https://kokonutui.com/docs/ai/ai-upload)、[Lightbox Grid](https://kokonutui.com/docs/cards/lightbox-grid)、[AI Inline Edit](https://kokonutui.com/docs/ai/ai-inline-edit)
- 设置与进度　[Switch Button](https://kokonutui.com/docs/buttons/switch-button)、[Metric Card](https://kokonutui.com/docs/cards/metric-card)、[AI Memory](https://kokonutui.com/docs/ai/ai-memory)、[Save Status](https://kokonutui.com/docs/feedback/save-status)、[AI State Loading](https://kokonutui.com/docs/ai/ai-loading)

[Slash Command Menu](https://kokonutui.com/docs/ai/slash-command-menu) 需要 Pro 授权。当前 `/` 和 `@` 菜单复用 Command Palette 的条目样式，匹配、插入与键盘操作沿用编辑器实现。

## 第二轮完整交互

前次清单中 24 个局部项目按对应注册表交互接入。保留分栏、编辑器、虚拟列表、快捷键和插件控制器。只显示真实记录，示例的定时任务、模拟执行、虚构文件和外部素材不得进入产品。

```text
真实业务快照 → 调用方筛选并计算展示数据 → Kokonut 受控组件
手势或键盘 → 预览、聚焦或临时布局 → 明确确认 → 唯一原业务命令
流式事件 → 按请求与会话身份合并 → 结束或取消 → 固定耗时与最终状态
```

- 子任务按共同父会话呈现轨道、连接、时间游标、详情和历史回放。查阅不重跑任务。会话工具组显示步骤、日志、耗时与折叠。文件变更按轮次显示检查点和回退状态。回退必须经过现有预检和确认。文件树支持键盘、计数和写入状态。差异支持逐块查阅和可撤销的审阅标记，审阅标记不得直接改写工作区。
- 代码运行视图来自 Pi 已发起的命令和输出，支持状态、代码、输出和有数值依据的图表。普通回答代码块不执行。划选改写由用户显式提交到当前 Pi 模型，只提供选中文字和指令，不带工具。结果支持差异预览、重试、接受和拒绝，接受仅更新可编辑草稿或评论。忽略失效请求结果。
- 模型选择器负责分组切换、选择和档位反馈，选项来自当前目录。提示建议支持预览与键盘采纳。语音使用真实采集状态，收音、完成与丢弃同属语音控制器。Pi 请求审批时提供调用详情与长按操作，取消或中断不批准，键盘可操作。不得增加额外授权种类或改变 Pi 策略。
- 附件按文件展示处理、失败、重试和移除。只有确知页数时提供页码入口，预览以真实文件为准。记忆面板按工作区展示加载、搜索、单条查看及已有控制器允许的操作。只读数据不提供伪写入。用量曲线和周期选择只基于实际日期序列。
- 背景跟随指针、暂停离屏绘制。插件网格支持拖动、键盘排序与尺寸调整，布局不改安装状态。空状态插画随加载及内容变化。多步提醒从真实检查结果派生。图片从缩略图进入预览，关闭回到原位置。浮层从触发器变形，保留焦点归还。通知按同一 ID 从等待进入成功或失败。状态岛合并多任务并切换详情，操作工具坞支持边缘停靠、键盘和子菜单。
- 验收使用本地浏览器场景检查组件产生的内容、交互回调、取消路径、键盘和减少动画。使用可重复的本地数据驱动，不发送真实模型请求、不执行生产写入。分别记录产品调用位置、实测范围和业务约束。

## 上下文用量与 Pi 压缩

工具栏在模型选择旁使用 [AI Context Meter](https://kokonutui.com/docs/ai/ai-context-meter) 的百分比圆环和详情面板。保留模型选择、缓存信息和账户额度入口。点击或键盘可固定面板，悬停预览，Esc 和外部点击收起。键盘焦点能到达压缩操作，触摸屏可直接点击。

```text
Pi 当前模型和 SettingsManager → 当前请求的有效窗口、自动压缩线
  → 主轮次 ModelComplete → V4 快照与同请求的恢复数据 → 受控面板
用户点击立即压缩 → 当前会话已有 /compact 入口 → Pi session.compact
  → 压缩完成事件 → 更新总量，清除旧分类 → 下一次请求补齐明细
```

- 环和数字同步滚动，彩色条、分类行联动高亮。各项分母均为完整窗口，空闲量为窗口减已用量。按来源字符比例拆分的 token 标明估算，无分类时只展示已用和空闲。不得将混合来源冒充文件或填入示例数值。
- 标线取 Pi 当前有效窗口减去实际保留量，自动压缩关闭或历史记录未知时不画线。模型切换不沿用上个模型的标线。摘要请求不得覆盖主请求数据。压缩按钮沿用现有禁用条件，禁止重复提交、修改草稿或根据演示计时器自动压缩。
- 浏览器验收覆盖中英文、深浅色、触摸、键盘、悬停、动态更新、未知阈值和压缩回调。运行时验证主请求投影、禁用与恢复。

## 输入栏的 AI Model Selector

聊天输入栏和子 Agent 设置直接使用 AIModelSelector。组件绘制唯一的模型按钮和弹层，内部直接渲染模型行与档位。模型按钮直接放在输入栏，与 AI Context Meter 并列。两者不共用胶囊底板。展开时仍显示模型标识、名称、橙色强度刻度、档位名称和旋转箭头。面板左侧与按钮对齐，空间不足时避开屏幕边界。

- 直接展示模型列表，显示模型标识、名称、目录描述或已知的提供方和窗口信息。选中行绘制勾选动效。多个提供方在同一个列表中按组显示。点模型行直接提交该连接与目标模型，不打开供应商子菜单。切换期间锁定选择，连接刷新后仍要校验用户点中的模型。长列表滚动，不提供搜索、过滤或搜索快捷键。保留锁定原因、视觉能力、Fast 和模型管理。
- 思考档位取自当前模型。点击、拖动、左右键、Home 和 End 都使用同一个受控值。滑块宽度随档位数变化，说明随当前档位切换。没有可调档位时不生成虚假选项。上下键在列表中循环切换模型并跳过锁定行，单次操作只提交一次。关闭时按现有策略还原焦点。
- 浏览器验收覆盖短列表、多个连接、窄屏触摸、暗色、拖动、键盘、禁用与上下文按钮同屏。点击一次按钮即显示唯一模型面板。从空选择点选后同一面板更新当前模型及可用档位。设置表单直接列出各提供方的模型，保留默认、继承、管理和选中后关闭的行为。

```text
Pi 模型目录与生效选型 → V4 Composer 或子 Agent 设置 → AIModelSelector 按钮与面板
用户选择模型与分组 → 已有连接/模型 owner → 确认目标目录与模型后提交 → 当前会话回传选型 → 刷新勾选、刻度和说明
```
