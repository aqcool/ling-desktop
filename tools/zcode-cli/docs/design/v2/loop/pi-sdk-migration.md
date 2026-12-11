# Pi SDK 核心迁移

本文记录迁移阶段的设计。当前本地桌面入口、执行器边界和产品范围见 [桌面产品范围](../../../../../../docs/specs/desktop-feature-retirement.md#本地桌面-agent)。

迁移目标是让 `@earendil-works/pi-coding-agent` 执行正式会话，覆盖 Agent 循环、模型上下文、会话历史和扩展生命周期。本轮只切换本地桌面普通对话。首版优先采用 Pi 原生工具及扩展，已有 ZCode 能力逐项确认是否迁回。旧历史由独立迁移插件导入。

## 本地桌面首版

Host 校验可信连接为 desktop-continuous、本地 workspace 且 CLI 声明 desktopPi，清除调用方同名标志后，仅为首发、普通发送与编辑重试注入 desktopPi。手机、远端工作区、Bot、自动化、闲时任务及特殊命令保持原执行路径。旧 CLI 不接收新增字段。一次执行内不切换引擎，队列按原始输入路由。

每个本地产品轮从原生 JSONL 恢复同 ID 的 Pi SessionManager，AgentSession 负责模型与原生工具循环。CLI 负责输入准入、压缩边界和 V4 事件，SQLite 保存桌面投影、索引和待提交变更。Pi provider 通过 CLI 模型端口读取含附件的活动上下文，工具结果提交后才允许下一步请求。停止传播到模型、审批和 Pi。Pi 出错时直接报告，禁止重播到旧循环。独立迁移插件用于导出到原生 Pi。

本地桌面对话加载第五阶段允许的 Pi 资源。未获 Pi 信任的工作区不得自动执行项目代码。普通 Agent 按 Pi 默认直接执行可用工具，只有已加载的 Pi 扩展请求确认时才显示桌面单次审批。计划模式仅提供只读工具。旧插件、工作流和子 Agent 不自动注册到 Pi。

## 桌面模型请求与鉴权

本地普通对话的主模型每轮使用独立的 Pi ModelRuntime 和按供应商隔离的凭据视图。设置页继续管理协议、地址、模型、密钥与选项。Anthropic Messages、OpenAI Chat Completions 和 Responses 通过 Pi 原生 API 发出流式请求。每个物理请求使用本轮绑定的模型配置，迁移适配器按桌面供应商 ID 投影模型与 API Key。订阅由 Pi OAuth Provider 登录，Pi CredentialStore 在同一加密库内串行续期。智谱账号通过专用 Provider 获取当前项目授权，保留账号范围校验、验签及加速卡身份。凭据按字面值传入，禁止从环境替换、执行命令或写入 Pi 配置。缺少凭据或请求失败不得切回另一引擎。

```mermaid
sequenceDiagram
    participant A as Pi AgentSession
    participant C as CLI
    participant H as Host
    participant M as Pi ModelRuntime
    A->>C: 准备活动上下文、工具与请求预算
    C->>M: 注册所选模型、协议与受保护的 fetch
    alt 订阅
        M->>M: 读取加密凭据，按需加锁续期并保存
    else 智谱专属账号
        M->>H: 专用 Provider 请求当前项目授权
        H-->>M: 身份校验结果与单次请求材料
    end
    M-->>C: 原生流通过现有代理、签名和选项映射
    C-->>A: V4 投影提交后交付模型结果
```

验收覆盖三种协议的路径、模型 ID、鉴权头、推理档位、取消、工具回传与冷恢复。标题及非桌面调用保持原路径。本地桌面压缩使用第四阶段的 Pi 摘要路径。

## 接入点

当前 V4 的首发、发送、队列提升和选区辅助会话均经过 `startPromptTurn`，随后由 `ZCodeApp.sendInput` 提交。`createZCodeApp` 创建 `AgentRuntime`，`executeTurnCommand` 按已接纳的输入选择 `runDesktopTurn` 或原 `runRegularTurnLoop`。独立 CLI、子 Agent 和工作流也直接或间接构造 `AgentRuntime`。

在 CLI bootstrap 的会话装配边界创建 Pi `AgentSession`。协议处理器通过 CLI 的会话契约调用执行、停止和读取能力。通过 `AgentRuntimeDeps.runDesktopSession` 注入 SDK。Pi 类型留在 CLI 适配层，跨进程仍通过现有 ZCode V4 协议和运行时校验。每个 workspace 保留现有可信 Host 路由和进程部署方式。

| 入口                          | 当前提交路径                                                   | 迁移后的权威结果                                          |
| ----------------------------- | -------------------------------------------------------------- | --------------------------------------------------------- |
| 本地桌面普通对话               | Composer → V4 `sendText` / `createSession` → `startPromptTurn` | CLI 串行准入，Pi 执行，V4 发布产品投影                    |
| 手机远控                      | 当前 Host attachment → owner/lease → 同一 V4 入口              | 沿用原执行器，手机从 V4 snapshot 和 gap replay 恢复 |
| 独立 CLI、Bot、自动化、工作流 | 各自入口 → `ZCodeApp` 或子 runtime                             | 保留原执行路径，原生 Pi 终端由独立命令启动              |
| 历史、编辑、分叉              | V4 冷恢复和目标校验 → CLI 会话历史                             | CLI 校验目标和权限，按活动分支重建 Pi 会话   |

## 状态与时序

| 状态                                        | 写入者                           | 对外接口                                                            |
| ------------------------------------------- | -------------------------------- | ------------------------------------------------------------------- |
| 已接受的输入、FIFO、提升、Stop 后的队列状态 | CLI `CommandInbox`               | 现有命令回执和队列投影。Pi 内部队列只接收 CLI 已裁决派发的输入      |
| Agent 循环、provider 请求和模型侧上下文     | Pi `AgentSession`                | 注入 `ModelRuntime`，从现有 provider 配置和鉴权材料解析本次执行     |
| 对话树、活动分支和压缩记录                  | Pi SessionManager | 桌面沿用原会话 ID，持久化活动路径及可恢复的 V4 元数据 |
| 标题、软删除、活动时间、CLI 会话索引        | CLI 会话元数据与现有索引发布链路 | `sessions-index`，同一字段仍只有一个写入者                          |
| 任务归属、置顶、归档和未读                  | Host 任务索引                    | 现有组织操作与 CLI 摘要镜像                                         |
| 产品轮、工具审批及远控补发                  | CLI 交互 broker 和 V4 publisher  | V4 commands、events、snapshot 与 replay                             |

```mermaid
sequenceDiagram
    participant Client as 本地桌面
    participant Host as Host owner/lease
    participant Inbox as CLI CommandInbox
    participant Pi as Pi AgentSession
    participant History as 会话持久化
    participant V4 as V4 publisher
    Client->>Host: 提交输入
    Host->>Inbox: 绑定工作区、会话和可信 clientMode
    Inbox-->>Client: 准入回执
    Inbox->>Pi: 派发已接受的产品轮
    Pi-->>V4: 通过 CLI 模型端口发布增量
    opt Pi 扩展要求确认
        Pi->>V4: 通过 broker 请求单次审批
        V4-->>Pi: 批准或拒绝
    end
    Pi->>History: 提交可恢复的消息与工具结果
    History-->>V4: 按稳定 ID 更新持久投影
    Pi-->>Inbox: prompt 完成，结束本次运行
    V4-->>Client: 桌面实时投影，手机快照和补发
```

- 保留 `workspaceIdentity?.trim() || workspacePath` 作为隔离键；真实目录用于执行。远端命令保留 `remoteSessionId`。新运行接管前须释放原 lease；异步结果须核对同一运行身份。
- ZCode 产品轮可能包含多个 Pi turn 或因 Pi 重试出现多个 `agent_end`。完成回执等待 `agent_settled` 和对应持久投影提交。停止等待 Pi `abort()` 完成，并保留 CLI 对后续队列的裁决。
- Pi 1.9.0 的 `subscribe()` 先于历史提交。桌面用 `turn_end` 扩展等待工具结果写入，通过调用 ID 和工具名匹配原请求，发布失败不回退重放。
- 未接入 Pi 的旧会话只读时不改写。首次本地桌面续聊才建立原生历史。独立插件仍负责显式导出。
- 会话冷打开先读历史，再初始化模型和扩展。模型不可用时仍可读历史。

## 第三阶段 · 本地历史

本地桌面普通输入首次进入 Pi 时启用会话存储端口。每个文件位于会话数据库旁的 `<db>.pi-sessions/<id>.jsonl`。Pi SessionManager 管理已提交的活动分支，原生 user、assistant、toolResult 保存正文，custom 条目记录桌面消息及工具投影与 ID 的对应关系。CLI 在原有 owner/lease 下串行提交，SQLite 的 session_entry 保存文件校验值和待发布状态，message/part 保留可重建的兼容投影和未完成写入。旧会话、远端、Bot 和自动化不因打开或读取而启用 Pi。混合输入复用同一桌面投影，下一次进入 Pi 时纳入最新活动分支。

```mermaid
sequenceDiagram
    participant C as CLI owner
    participant S as SQLite 投影
    participant P as Pi SessionManager
    C->>S: 提交输入或原子分叉和命令事实
    S->>P: 按稳定边界及子会话映射生成活动路径
    P->>P: 加锁并原子发布私有 JSONL
    P->>S: 确认版本及校验值
    C->>P: 冷恢复校验 ID、目录、身份和内容
    P->>S: 恢复缺失的消息投影
    C->>C: 继续执行或发送完成事件
```

分叉保留父文件引用，子会话使用独立 ID 和目标 cwd。OpenAI Chat Completions 的纯文本用户输入及分叉提示以字符串发送，图文保留内容块。稳定分叉包含目标回复，编辑分叉止于目标输入之前。重复命令复用子会话，事务失败不发布文件。发布中断保留待提交记录，重开重试。已确认文件损坏、缺失或被外部修改时停止写入，禁止静默覆盖。软删除不重建会话，永久清理同时清除对应文件。桌面实时交付和手机快照恢复继续复用 V4。Pi CLI 可打开文件，程序不支持两个客户端同时编辑同一文件。

验收使用临时数据库、Pi 原生读取和脚本化模型，覆盖首发、工具往返、重启、投影丢失、取消后续聊、分叉截断、父子隔离、重复提交和文件损坏。

## 扩展与权限

注入显式的 `ResourceLoader` 和工具集合。CLI 决定工作区信任、配置来源及工具注册资格。Pi 执行工具前校验参数并遵循 Pi 扩展的决策和会话取消信号。原生 Pi 工具和注册工具均遵守同一准入规则。模型凭据通过现有可信来源注入，日志只记录所需的诊断字段。

以 Pi 自带工具和 Pi 扩展作为首版工具来源。ZCode 的 MCP App、插件工具、子 Agent 和工作流分别确认迁回范围。MCP 连接在同一会话里只有一个所有者；为同一服务器启用 Pi MCP 扩展时，资源、工具审批和 UI 集成也绑定同一个连接。

## 旧会话迁移插件

插件由用户在目标工作区显式运行。按旧会话 ID 读取 CLI 数据库的一致快照，复用当前可见分支投影，过滤已删除会话和运行时内部提示。目标文件保留原会话 ID、文本角色、时间、标题和可见历史，工作区目录匹配后才允许迁入。旧工具调用作为历史上下文保存，导入过程中不执行。源数据库始终只读；正在运行的目标 Pi 会话、审批、队列、插件、凭据和 Host 组织态不参与迁移。

首个可验收范围是含文本的本地活动分支。附件显示历史名称，工具记录保留文本详情，原二进制仍由旧会话保存。遇到不能生成有效 Pi 历史的条目时，以可操作错误中止。完成文件通过原子写入发布，已存在的目标不覆盖。重复运行检查同一会话的导入标记；已有其他会话占用目标 ID 时显式报错。

插件和 Pi 原生终端试用命令见 [迁移插件契约](../../../../tools/pi-session-migration/CONTRACT.md)。

## 验收场景

| 场景           | 设置和操作                                                                         | 断言                                                                                                      |
| -------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| 首发和工具     | 固定 provider 返回一条流式回复及一次需要审批的工具请求，分别允许和拒绝             | 桌面显示同一产品轮；拒绝无副作用；获准的调用执行一次；完成、工具结果和 V4 行与持久条目对应                |
| 并发提交与取消 | 桌面和手机对同一个工具执行中的会话提交多条输入，从另一端停止当前轮                 | 单一 FIFO 和 run ID；停止后下一轮仍可启动；按当前规则保留暂停队列；断开的手机重连时从 replay 恢复完整投影 |
| 历史和工作区   | 重启 CLI，先打开新会话历史再续聊；增加同路径、不同 identity 的远端会话             | 历史可以先显示，续聊使用正确分支及模型；工作区间历史、队列和工具注册相互隔离                              |
| 旧会话         | 在同一工作区调用迁移插件，导入包含活动分支、工具结果和附件名的旧会话，再用 Pi 打开 | 原会话 ID 与可见历史一致；重复导入不覆盖；源数据保留；可用 Pi 继续对话                                    |
| 扩展           | 在 CLI 和 App 启用 Pi 原生工具及所选 Pi 扩展                                       | 工具 schema、权限、事件、产物及取消覆盖选定范围                                                           |

优先复用对话用例目录的 A/B/E/F、HF 和现有远控回放。相应正式入口切换到 Pi 前更新用例目录和覆盖矩阵。本次先切换本地桌面，远控、Bot 和自动化另行验收。

隔离 SDK 验证使用 Pi 1.9.0 和本地脚本化 provider，已复现流式事件、工具审批、拒绝路径、取消、自动重试、`agent_settled`、以指定 ID 写入 JSONL 并冷恢复续聊。Pi 原生 RPC 已加载扩展、执行迁移命令并打开导入的会话。迁移夹具覆盖活动分支、有名称占位的附件、工具结果、并发导入和目标冲突。桌面 CLI 使用脚本化 provider 验证了原生工具审批与结果回传、停止、SQLite 冷恢复和非桌面输入隔离。真实 provider 与手机端到端联测待验证。

参考资料 [Pi SDK](https://docs.pi.dev/latest/sdk)、[会话格式](https://docs.pi.dev/latest/session-format)、[ZCode 冷恢复](../../../../../../docs/v4-refactor/17-cold-resume-runtime-activation.md)及[运行时边界](../../../../../../docs/agents/runtime-boundaries.md)。

## 第四阶段 · 本地上下文压缩与会话树

本地可信桌面普通轮和手动 compact 命令使用与普通对话相同的 Pi ModelRuntime 配置和凭据来源，取消信号沿本次调用传递。供应商 HTTP 错误由 Pi isContextOverflow 识别超窗，重试逻辑沿用 HTTP 错误和状态码，并接收稳定的超窗分类。Core 继续决定自动阈值、超窗重选、最近完整轮保留范围和 V4 事件顺序。Pi generateSummary 负责序列化待压缩对话、应用用户要求和校验摘要，禁止执行工具、写入截断摘要或切回旧模型重发。避免再启用 AgentSession 的第二个自动调度器。远端、手机、Bot、自动化保持原入口。

```mermaid
sequenceDiagram
    participant C as CLI owner
    participant P as Pi SDK
    participant S as SessionStore
    C->>P: 手动、阈值或超窗触发，传入选中历史和取消信号
    P->>C: 返回完整摘要或失败
    C->>S: 提交摘要和保留段锚点
    S->>P: appendCompaction 并发布当前树
    C->>C: 交付边界和完成事件
    C->>S: 回退或撤销回退
    S->>P: 复用对应分支并持久化叶子
```

原生 compaction 的 firstKeptEntryId 指向保留段第一条模型消息，无保留段时按 SDK 约定指向压缩节点自身。恢复、分叉按各自路径重建引用，摘要前的分叉不继承未来摘要。回退后保留旧路径，冷恢复需同时修复回退游标和旧分支投影，重新选择已有路径时复用原节点。再次压缩把已有摘要单独传入 Pi 增量摘要接口，不重复序列化到新对话。桌面消息列表仍保留完整历史。验收检查实际摘要请求、拒绝截断、冷恢复续聊、压缩前后分叉及回退后原生树的路径和叶子。

## 第五阶段 · 本地扩展和 Skills

本地桌面普通轮通过 Pi DefaultResourceLoader 发现用户目录（默认 ~/.pi/agent，可由 PI_CODING_AGENT_DIR 指定）下的 extensions 和 skills，并遵循 Pi 的 .agents/skills 规则。项目 .pi 资源和项目级 .agents/skills 仅在 Pi ProjectTrustStore 对当前工作目录返回 true 时启用。未决定和拒绝均不加载项目资源，不改写信任。仅采用 settings.json 的本地 extensions 与 skills 路径和排除规则，不自动下载安装包。扩展在 CLI 进程内执行，加载即具有本机代码权限，工具审批不能隔离扩展初始化。

每轮重新绑定 Pi 的事件与工具注册表，结束时发送 session_shutdown 并释放运行时。普通轮允许 pi.registerTool 注册工具，禁止覆盖桌面内置工具和重名注册，工具参数由 Pi 校验，按需转交 Pi 确认、取消和结果。只读轮关闭外部代码扩展，仅保留内置只读工具和 Skills。扩展加载失败或冲突在模型请求前报告，不把扩展错误正文或凭据写入日志。工具和 Skills 不注入压缩请求。旧插件、扩展命令、UI、远控、Bot、自动化不在此阶段接入范围。

```mermaid
sequenceDiagram
    participant C as CLI owner
    participant P as Pi AgentSession
    participant E as 已信任扩展
    C->>P: 按工作目录和信任决定加载本轮资源
    P->>E: 注册工具并触发 session_start
    P->>C: 传递工具 schema、Skills 目录和展开后的本轮输入
    C->>P: 发起模型请求并接收工具调用
    P->>C: 仅在扩展请求确认时等待桌面答复
    P->>E: 仅执行已批准的调用
    E->>C: 通过 Pi turn_end 提交结果
    P->>E: session_shutdown
```

验收使用隔离的 Pi 用户目录和工作区，验证信任前后资源发现、/skill:name 参数展开、原始输入展示、用户与项目工具、拒绝和批准、只读与冲突处理、重复轮次和打包后 TypeScript 扩展导入。显示历史保留原始命令，模型本轮使用展开文本，附件和引用保留。

## 第六阶段 · 扩展状态与自定义命令

仅在本地桌面普通轮启用。沿用上一阶段的信任和只读规则。已有桌面命令优先，保留 /skill: 命名空间。Pi 按 registerCommand 的调用名分发参数，未匹配输入沿用原路径。纯状态命令正常完成且不发起模型请求，包括标题生成和后台记忆提取，命令通过 sendUserMessage 发起的本轮请求须等待结束。失败不得回落为普通模型请求。暂不接入扩展 UI、交互式会话控制和后台任务。

Pi JSONL 是 appendEntry 状态的唯一持久化来源。按轮收集直至 session_shutdown，成功后依次挂在本轮末条投影之后，拒绝 zcode. 保留类型。状态不拼入桌面消息或供应商请求。恢复只读活动分支，不重放命令。回退和取消回退分别选择对应状态，分叉仅按 copySources 的消息映射继承前缀。SQLite 仅暂存首次生成子文件需要的映射。

```mermaid
sequenceDiagram
    participant C as CLI owner
    participant P as Pi AgentSession
    participant E as 已信任扩展
    participant S as PiHistory
    C->>S: 读取当前输入之前的活动路径
    C->>P: 绑定扩展并提交输入
    P->>E: 匹配命令并传递参数
    E->>P: appendEntry 或 sendUserMessage
    P->>E: 请求结束后触发 session_shutdown
    P->>C: 返回成功轮次的原生增量
    C->>S: 按活动叶子发布 JSONL
    C->>C: 发布 TurnComplete
```

验收覆盖无模型命令、参数、命令触发模型、失败隔离、保留类型、冷恢复、回退和分叉边界，验证扩展私有数据不进入模型或桌面投影。

## 第七阶段 · Pi 上下文与扩展消息

本地桌面普通轮使用 Pi 的 transformContext 和 convertToLlm 生成最终请求。Core 仍负责附件、引用、浏览器上下文、缓存、压缩重选和确认交互。完成这些投影后，按活动路径合入 Pi 扩展消息，再交给原生 context、context_with_system 与系统提示处理。扩展可删改、排序和注入消息。钩子失败时在网络发送前终止，不能退回未过滤的正文。同一份请求的传输重试复用投影，压缩重选后重新计算。临时上下文变更不写回历史。

pi.sendMessage 与 before_agent_start 返回的消息保存为 Pi custom_message，保留 customType、content、display、details。模型只接收 Pi 转换后的正文。display 仅用于呈现，appendEntry 仍为私有状态。命令可以只追加消息或通过 triggerTurn 启动模型，触发时用扩展消息替代当前命令。当前运行中的排队交给 SDK，未启动运行的 nextTurn 消息随下一次模型输入交付。只发布成功轮次，恢复、回退、分叉按既有消息锚点隔离，禁止伪造 zcode. 条目。暂不接入 UI、远控、Bot、自动化和旧插件。

```mermaid
sequenceDiagram
    participant C as Core
    participant P as Pi AgentSession
    participant E as 扩展
    participant M as Pi ModelRuntime
    C->>P: 恢复活动分支并提交输入
    P->>E: before_agent_start
    E->>P: 扩展消息或系统提示修改
    P->>C: 准备本轮附件和压缩后的历史
    C->>P: 本次请求投影
    P->>E: context 和 context_with_system
    E->>P: 返回本次有效上下文
    P->>M: convertToLlm 后发送
    P->>C: 成功后发布原生消息和扩展状态
```

验收使用隔离工作区及脚本化模型，检查实际请求的删改顺序、附件保留、工具续轮、扩展消息去重、命令触发、故障隔离、冷恢复与分叉。复跑桌面压缩、分叉、回退和刷新用例。

## 第八阶段 · Pi Agent Loop

本地桌面普通轮只由 Pi AgentSession 驱动模型、工具批次和扩展续轮。旧 Core 的 runModelBackedTurnStep、普通工具调度及停止判断不再驱动 Pi 请求循环。共用的单次请求端口保留连接准入、鉴权、媒体预算、流式投影、用量、取消与故障恢复，Pi ModelRuntime 的真实流式增量同时进入 SDK。Core 首次准备桌面输入，纯模型与工具续轮沿用 Pi 原生消息，压缩或外部输入改变历史时刷新桌面投影。压缩重试不得重放已完成工具。

Pi 独占工具执行，扩展要求的确认先于执行，结果批次逐项核对后提交。扩展请求继续、工具后续、截断续写和已接纳引导均由 Pi 安排下一次推理。纯文本响应允许成为中间步骤，桌面最终完成及稳定分叉边界仅在 Pi 成功结束后确认一次。取消与失败不得提交成功边界。UI、远控、Bot、自动化和非 Pi 输入保持原入口。

```mermaid
sequenceDiagram
    participant C as CLI owner
    participant P as Pi AgentSession
    participant M as Pi ModelRuntime
    participant E as 工具与扩展
    C->>P: 绑定本轮输入、审批和存储
    loop Pi 选择下一步
        P->>C: 申请单次请求与桌面上下文
        C->>M: 准入连接与本次请求
        M->>P: 原生流式增量与回复
        M->>C: 桌面流与用量
        P->>E: 按 Pi 决策执行工具，触发边界事件
        P->>C: 核对并提交本批结果
    end
    P->>C: 会话结束
    C->>C: 固定最终分叉边界，发布历史与 TurnComplete
```

验收用脚本化模型验证真实 message_update、turn_end 和 agent_before_settle 的连续请求、工具调用恰好一次、截断续写、最终边界与冷恢复。复跑压缩、审批、停止、分叉、非桌面隔离与桌面 E2E。

## 第九阶段　本地桌面由 Pi 管理物理请求

普通对话和压缩摘要共用 Pi 的请求执行路径。Core 只准备媒体、预算和上下文，消费标准事件并写入会话。冻结的模型句柄提供连接和准入能力，保留来源标头、动态鉴权、代理和限流策略。Pi 每次尝试重新取得连接，直接调用 ModelRuntime.streamSimple，负责取消、重试和终态。禁止借用旧 Model.streamText、generateText、AI SDK 流或异步局部变量回调发送请求。缺少原生连接时直接失败。

```mermaid
sequenceDiagram
  participant P as Pi 会话
  participant C as Core 投影
  participant A as 模型连接与准入
  P->>C: 准备输入与预算
  C-->>P: 已投影的消息
  loop 尚未提交输出且允许重试
    P->>A: 获取槽位和本次凭据
    P->>P: ModelRuntime.streamSimple
    P-->>C: 增量与用量
    P->>A: 报告结果并归还槽位
  end
  C-->>P: 提交完成或超窗后重新投影
  P->>P: 结束或继续下一轮
```

验收覆盖禁用旧接口后的普通对话与压缩、瞬态失败重试、取消、工具与签名、超窗恢复和打包后的两种 OpenAI 协议。已发出的可见内容不得在同一请求内自动重放。非桌面入口保持原有模型执行路径，UI 和协议不变。

## 本地桌面迁移收尾

Pi AgentSession 的 prepareRequest 在每次逻辑请求前选择 SessionManager 活动分支、系统提示和工具。桌面在这里提供经过压缩与媒体限制的输入、引用、浏览器上下文和输出续写提示。保留与活动投影一致的 Pi 原生助手消息及工具结果，包含真实用量、签名、工具参数及顺序。禁止把已压缩、已回退、跨模型不兼容或被媒体策略剔除的内容重新加入请求。扩展临时改写不写回持久层。

```mermaid
sequenceDiagram
  participant S as Pi AgentSession
  participant D as 桌面会话
  participant X as Pi 扩展
  participant M as Pi ModelRuntime
  S->>S: prepareRequest 选择活动分支
  S->>D: 准备压缩、附件、媒体预算和提交入口
  D-->>S: 桌面上下文
  S->>X: transformContext 与 convertToLlm
  S->>M: 已转换的上下文
  M-->>D: 流式投影与用量
  D-->>S: 提交结果或超窗后更新上下文
```

同一逻辑请求的传输重试复用转换结果。超窗压缩重建上下文后再运行钩子。桌面不持有额外的原生对话副本。扩展可使用 Pi 的请求正文和响应事件，桌面认证、目标地址与传输策略始终由本轮绑定决定。验收须覆盖冷恢复后的原生用量、扩展事件顺序、续写、工具结果、同一请求重试、超窗重建、分叉和回退。保留 UI、非本地入口及独立旧会话迁移插件。

运行中扩展通过 sendUserMessage 追加的跟进输入由 Pi 队列排序。桌面原始请求不重复插入，跟进消息按对应助手回复前的位置保存在 Pi 分支，冷恢复后只出现一次，不新增桌面用户行。与普通输入相同，认证、附件限制和权限判断仍然适用。

## 本地 Agent 与 Plan

已有执行状态是模式的唯一来源。Plan 向 Pi 提供规划指令和 read、ls、grep、find，禁用外部代码扩展。退出 Plan 后下一轮恢复 Pi 普通工具。build、edit、guarded、yolo 均使用 SDK 默认执行语义，不解释旧权限规则，不因 guarded 进入只读。保留任务工具禁用清单、工作区信任和执行时的 Plan 限制。现有界面文案不变，不引入新的角色、权限插件或持久授权。

```mermaid
sequenceDiagram
    participant C as CLI
    participant P as Pi AgentSession
    participant D as 桌面
    C->>P: 按本轮 Plan 状态配置工具
    P->>P: tool_call 检查可用性并执行已加载的扩展
    opt 扩展调用 confirm 或二选一的 Yes/No 确认
        P->>C: 传入当前工具 ID、参数、提示及取消信号
        C->>D: 注册单次请求并发布 PermissionRequested
        D-->>C: 按 requestId 应答
        C-->>P: 发布 PermissionResolved 并返回选择
    end
    P->>P: 按扩展返回的 block 决定是否执行
```

验收覆盖无扩展直接写入、扩展阻止、明确确认的同意与拒绝、取消、Plan 与普通模式往返。工具上下文按异步调用隔离，无法绑定的确认不得自动同意。无新增协议，不改变手机、远控、Bot、自动化与旧引擎。

## 本地桌面模式选择器

本地桌面普通会话输入框显示 Agent 或 Plan。菜单用单选项切换，重复选择保持当前模式。Agent 允许直接执行命令和修改文件，Plan 仅检查并规划。本地菜单仅显示 Agent、Plan 两个互斥选项，不显示旧权限标题、分隔线或权限档位。切换不改写旧权限配置。Plan 保留快捷退出，窄屏保留可访问的当前模式名称。循环模式快捷键在本地切换 Agent 与 Plan。远程工作区、Web 和手机仍使用原菜单。

```mermaid
sequenceDiagram
    participant UI as 模式菜单或快捷键
    participant D as 当前 Composer 草稿
    participant P as Pi
    UI->>D: plan 或 plan-off
    D-->>UI: planEnabled 决定按钮和单选状态
    D->>P: 发送时随本次输入冻结 planEnabled
    P-->>P: 按该轮模式生成工具集
```

切换不发送消息，不清空输入、附件或模型，不改变已接纳的请求。验收覆盖 Plan 首发、刷新恢复、切回 Agent 后续聊及两次请求实际工具集。

## 本地工具卡终态

```text
Pi turn_end → DesktopTurn 按 ID 与名称核对整批结果 → Runtime 发布 ToolCallResult 或 ToolCallError → V4 更新同一行 → 回合结束
```

Pi 跳过旧执行器后仍须在下一次模型请求前完成桌面工具卡。原生 Bash 成功时显示 stdout，非零退出显示真实错误，每次调用仅一个终态。缺失结果的保护、取消和已有历史存储保持原有行为。

## 统一模型执行

本地桌面使用 Pi AgentSession。远端、Bot、自动化、子任务和辅助生成保留各自的会话、工具权限与投递方式，模型端口的流式和一次性生成均由 Pi AI 执行。单次生成消费同一条流。每次尝试沿用绑定的鉴权、网络策略、超时和预算，输出已提交后不得重放。兼容网关的视频输入在请求序列化时转换，禁止把视频伪装成图片发出。无任何旧模型 SDK 回退。

```mermaid
sequenceDiagram
    participant C as 调用方
    participant A as 模型端口
    participant P as Pi AI
    C->>A: 请求和取消信号
    A->>A: 准入并绑定当前凭据
    A->>P: 消息、工具、受保护的传输
    P-->>A: 内容、工具调用、用量或错误
    A-->>C: 顺序事件或汇总结果
```

验收覆盖三种协议、工具调用、结构化输出、视频、取消与请求失败。远端和 Bot 不加载本地桌面扩展。

模型请求的生产依赖不包含 Vercel AI SDK。共享 UI 仅在编译组件类型时使用 `ai`，只读分享入口无需单独声明它。

共享模型端口收到正常停止事件，但没有内容、工具调用和用量时，在请求预算内最多重试一次。持续空响应必须报告失败。调用方取消后立即停止等待。

支持会话中途系统消息的模型通过 Pi 的 `supportsMidConvoSystemMessages` 保留增量提醒，避免把任务中途的提示提前到初始指令。

### 独立桌面入口

本地工作区由桌面直接启动 Pi 进程，CLI 不解析桌面引擎切换参数。共享协议、持久化和资源归属以 [桌面独立进程规格](../../../../../../docs/specs/desktop-feature-retirement.md#独立-pi-进程) 为准。
