---
description: "Web GUI 的模型选择：/model 弹窗与 composer 模型位共用一份按提供方分组的会话级目录；供模型路由的用户与维护者阅读。"
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-model-selection

[English](README.md) | 中文

桌面端和 Web 交互遵循[产品采集策略](../product-analytics/README.zh.md)。

## 概述

输入框和 `/model` 命令共用会话模型目录。输入框还可以调整推理强度。变更从下一次请求生效，本地可继续子代理可以独立选择模型。

## 目录

- [使用本包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [进一步探索](#further-exploration)
- [模型体验](#model-experience)
- [已知限制与延期工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用本包

DeepSeek 账号和 API Key 路由显示为独立提供方分组，各自展示相同的已配置模型目录。

尚未选择模型或已保存的模型不在目录中时，点击“请选择模型”打开 `/model` 搜索面板。面板提供加载、空列表和重试状态。

与 `ui-conversation` 和命令包一起挂载本插件。点击当前模型打开 Kokonut UI 选择器。在列表中切换模型，拖动滑块或按方向键调整推理强度，按 Escape 关闭。

右键单击模型选择器，或聚焦后按 Shift+F10，打开插件设置和 `/model` 搜索入口。从这里搜索会保留输入框草稿。

### 模型与推理强度

使用 `/model` 按模型名称、ID 或描述搜索。用方向键移动，按 Enter 选择。

清空搜索内容即可恢复按提供方分组的完整列表。

DeepSeek 账号和 DeepSeek API 排在前面，其余提供方保持目录顺序。选择器显示模型说明和提供方名称。中文界面翻译标准思考等级，自定义档位保留提供方给出的名称。DeepSeek 仅在默认或当前已选档位为 `off` 时显示该选项。

两个入口切换模型时都采用目标模型的默认推理强度。重新选择当前模型会保留现有档位。提供方未指定默认值时，选择“默认”会省略推理强度参数。

### 模型名称扩展

选项菜单通过 `conversation.input.model.label` 显示当前模型，传入 `placement: 'trigger'`、提供方 ID 和显示名、模型目录条目及选中状态。

扩展渲染非交互的内联内容。默认显示模型图标、名称和可选的本地化角标。选择器通过 Kokonut UI 的 `icon` 参数显示模型或提供方图标。

以 type-only 方式导入本包的 `/client` 声明，再通过 `ctx.slots.inject('conversation.input.model.label', () => ctx.slots.register({ name: 'conversation.input.model.label' }, ModelLabel))` 注册。`ModelLabel` 的 props 从 `PropsRuntime<'conversation.input.model.label'>` 派生；用提供方 ID 选择 Tailwind 类，并保留 `model.name` 作为文字。注册随声明和贡献插件的生命周期清理。

### 不可路由的会话

目录可用性不会阻止使用已保存选择发送消息；请求执行负责报告凭据缺失或模型不可用。刷新及刷新失败期间保留上次显示的选择和分组。Host 重置时清空这些显示。退登后选择器隐藏账号提供方，同时保留已保存的提供方／模型 ID 和推理强度。再次登录且该模型可用时恢复目录名称。既有会话日志保持不变。

### 选择失败

当会话被其他写句柄占用时，模型选择失败提示用户退出其他正在运行的 DSH 后重试。

会话级列表 `conversation.input.model.options` 在选项菜单的搜索入口下方追加控件。使用 `DropdownMenuItem` 支持方向键导航。Tab 关闭菜单。贡献项调用 `openPane({ key, title })`，显示注册到会话级 keyed slot `conversation.input.model.pane` 的内容；入口按钮的 `data-model-menu-pane` 必须与注册键一致。一级与二级贡献项均收到 `locked`、`reportFailure(message)` 和 `dismiss()`：锁定包含模型或推理等级保存中状态，失败由菜单宿主的 toast 提示，关闭时同步聚焦触发按钮，供贡献方随后打开其他浮层。设置与确认逻辑由贡献插件负责。菜单把二级面板呈现为以 `title` 命名的分组；面板自行设置初始焦点，未设置时焦点停留在菜单容器上。Escape 将焦点还给入口行；Tab 关闭二级面板而不激活开关。

-----

<a id="understand-the-implementation"></a>
## 理解实现

输入框直接向 `AiModelSelector` 传入模型目录、当前选择和变更回调。模型过多时在列表内滚动。插件设置由同一入口的快捷菜单提供。

<details>
<summary>实现细节——点击展开</summary>

`ModelSelect` 和 `/model` 共用[提供方排序](src/client/provider-order.ts)和[选择规则](src/client/directory.ts)。[popupSelect API](../ui-commands/README.zh.md#use-this-package) 负责分组[文本搜索](../../util/text-search/README.zh.md)。

两个入口共用一份由 `ModelDirectoryResolver`（`ctx.modelDirectories`）持有的会话级目录：`/model` popupSelect 贡献项（经 `ctx.commandUi` 注册）与 composer 的具名 `conversation.input.model` 位都经 `models.catalog` 加载会话的可用目录、通过同一个 `ModelDirectory` 实例提交，因此任一入口所做的切换正是另一个入口接下来显示的。目录加载与选择共享一个代次计数器，旧响应不会覆盖新结果。目录把最近一次提交的选择发布为 `pending`，直到它完成或被连接重置作废；连接重置丢弃所有常驻投影，并在显示前重新拉取 Host 恢复的选择。目录按会话惰性解析，随会话作用域一并 dispose（资源释放）；普通 Session 调用 `session.selectModel`，本地可继续子代理携带子 Session id 调用 `subagents.selectModelByUser`，并读取子代理自身的 `modelSelection` 投影。每份常驻目录都会直接在转发的 `llm/adapters-updated`、`llm/models-updated`、`settings/document-updated` 与凭据更新事件上重拉。

两个入口都订阅 Session control 流上的 `modelSelection` 更新。冷态子代理的选择通过短暂恢复的子级 Agent 记录，因此每个已打开的 Client 都能收到，无需再次请求投影。释放或重连会使待完成的选择失效。

</details>

-----

<a id="further-exploration"></a>
## 进一步探索

当仅了解模型界面还不够时，请阅读以下页面。这些页面从浏览器界面逐步深入到命令弹窗外壳与选择约定。

- [ui-commands](../ui-commands/README.zh.md)——`/model` 贡献项注册进的 popupSelect 外壳。
- [ui-conversation](../ui-conversation/README.zh.md)——声明 composer 的 `conversation.input.model` 位。
- [dsh-agent-default-model](../../core/agent-default-model/README.zh.md)——为从未选择的会话提供默认模型的默认模型服务。
- [客户端包映射](../README.zh.md)——相邻的浏览器 UI 包。

-----

<a id="model-experience"></a>
## 模型体验

两个入口提交的模型选择会间接影响模型：Host 会在下一次提示词组装边界为完整的 `ModelSelection` 创建快照，并负责使其对模型生效；运行中的步骤则保留已组装的选择。

#### KV Cache 影响

切换路由可能减少提供方侧后续请求的缓存复用，或使其失效；提示词前缀本身不受影响。

## 已知限制与延期工作

<a id="known-limitations-and-deferred-work"></a>

这些限制界定了当前模型选择界面。它们是当前包约束，不是通用模型路由器对比或任务积压。

- **选择需要既有会话**——普通 Session 和本地可继续子代理支持选择；一次性、未知模式和外部子代理保持只读。子代理选择要求拥有可恢复的本地子 Session 的访问权。
- **目录名仅供呈现**——选择与持久化使用提供方／模型／推理强度 id；目录查询或确切模型元数据查询失败的提供方以不可选失败行列出，重新加载前保持原样。
- **思考等级**采用模型公布的档位。没有可调档位时隐藏滑块。
- **目录角标**显示在 `/model` 的搜索结果和选项菜单的当前模型上。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者的工作上下文——点击展开</summary>

无。

</details>
