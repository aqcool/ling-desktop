# ZCode 产品能力关系图

## 目标

本文定义 ZCode 产品能力图的维护口径。关系图不是代码目录图，也不是组织架构图，而是用来回答：

1. 产品能力主要运行在 Renderer、Host 还是 ZCode CLI，或属于产品运行时之外的工程基础设施；
2. 每个顶层区域由哪些能力群组成；
3. 每个能力群包含哪些可独立维护的能力节点；
4. 不同节点通过什么语义产生依赖；
5. 跨团队修改时，需要邀请哪些能力 owner 共同评审。

## 图模型

```text
Top-level Area
  └─ Capability Group
       ├─ Capability Node
       ├─ Capability Node
       └─ Capability Node

Capability Node ── semantic relationship ──> Capability Node
```

- **顶层区域（Top-level Area）**：前三个区域按真实部署与状态边界划分为 Renderer、Host、ZCode CLI；第四个区域是产品运行时之外的工程基础设施。
- **能力群（Group）**：顶层区域内适合分配一个主要维护团队或负责人的能力集合，例如 Agent Core、账户权益、构建发布、测试自动化。
- **能力节点（Node）**：拥有独立产品语义、权威状态或提交副作用的可维护单元。
- **关系（Edge）**：只记录有明确产品语义的依赖，不把所有静态代码引用都画成产品关系。

## 命名规则

- 能力群、节点和 owner 统一使用“中文（English）”，中文是主要识别文本，现有英文名称保留在全角括号中。
- MCP、OAuth、CLI、UI、CDP、CUA、ARMS 等产品缩写不强制翻译，但仍应补足中文语义。
- 图中的名称描述产品能力，不直接复制目录名、类名或历史兼容层名称。

## 连线类型

| 类型        | 含义                                   | 示例                                                      |
| ----------- | -------------------------------------- | --------------------------------------------------------- |
| `state`     | 状态投影、权威事实或持久化关系         | ProductProjection 向 Conversation UI 投影                 |
| `runtime`   | 触发执行、调用或运行时承载             | Automation Scheduler 触发 Agent Turn Runtime              |
| `shared`    | 候选项、组件、配置或扩展资源共享       | Provider Registry 向 Model Selector 提供候选              |
| `delivery`  | 跨进程、跨端交付或恢复路径             | Mobile Replayable 经 Shared Host Attachment 进入同一 Host |
| `invariant` | 必须保持隔离、不得越权或不得共享的边界 | Task Index 不得成为会话正文权威源                         |

## 三层运行边界与工程基础设施

```text
Renderer（Desktop / Web / Mobile）
  Composer / Settings / Timeline / Charts / Workbench UI
                         |
                         | intent、query、projection subscription
                         v
Host（Local / SSH / WSL / Docker / Shared Host）
  platform services / process supervision / routing / attachment
                         |
                         | ZCode Protocol / service RPC
                         v
ZCode CLI
  AgentRuntime / CommandInbox / ProductProjection /
  session event journal / usage SQLite
```

| 运行层                    | 拥有的状态或副作用                                                                                         | 明确不拥有                                              |
| ------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| 渲染层（Renderer）        | 输入草稿、选择态、筛选范围、图表 range、UI projection cache                                                | Agent 运行态、会话正文、CLI queue、usage 事实           |
| 宿主层（Host）            | 窗口级服务、Credential、远程连接、进程监督、附件路由、平台 IO、远端权益请求、Telemetry/ARMS 发送           | conversation 正文、Agent turn、手机 replayable 业务状态 |
| 智能体运行层（ZCode CLI） | Agent/Turn、CommandInbox、ProductProjection、session event、模型/工具执行、会话恢复、usage SQLite 权威事实 | Renderer 草稿、窗口布局、Electron 平台状态              |

- Desktop Renderer、未来 Web App 和 Mobile Renderer 复用产品语义，但通过不同 attachment 接入 Host。
- SSH、WSL、Docker 和本地窗口都由 Host 建立工作区级连接；远程工作区必须贯穿 `workspaceIdentity` 与 `remoteSessionId`。
- Host 与 relay 只路由和交付，不复制 CLI 的 conversation、queue、snapshot 或 usage 权威状态。
- 桌面 `desktop-continuous` 与手机 `web-remote-replayable` 是 Host 交付能力；二者消费同一个 CLI ProductProjection，但恢复语义不能互相扩散。
- 能力图将 `desktop-continuous` 展示为“桌面连续通信（Desktop Continuous）”；这里的 `continuous` 指完整 direct realtime 通信 profile，不是“持续交付”，也不包含手机 replayable 的 gap/snapshot 恢复语义。

工程基础设施不属于上述三层，也不参与线上请求链：

```text
Renderer  ->  Host  ->  ZCode CLI
    \           |          /
     \          |         /
      +---------+--------+
                |
                | 构建、验证、度量、发布
                v
Engineering Infrastructure
  Build & Release Engineering
  Test Automation Platform
  Quality Intelligence & Engineering Governance
```

- 工程基础设施可以构建、验证、观测和发布前三层，但不能成为 Renderer、Host 或 CLI 的线上运行时依赖。
- Host 的“客户端更新生命周期”只负责客户端检查、下载、安装和更新完成呈现；CI 打包、签名、公证、制品上传、CDN 预热、灰度/稳定发布属于“构建与发布工程”。
- 测试平台拥有共享 harness、runner、capture/replay、fixture contract、跨平台执行和晋级工具；具体功能 case 的产品断言仍由相应能力群共同维护。
- 质量数据只记录测试结果、覆盖率、失败制品、时长、趋势和工程预算，不得混入 `/report`、ARMS/RUM、Conversation telemetry 或本地 App Usage。

## 能力群

| 顶层区域  | 能力群                                                              | 维护边界                                                                                                |
| --------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Renderer  | 对话与任务体验（Conversation & Task Experience）                    | Composer、Projection Store、Timeline、会话动作、任务导航、附件体验                                      |
| Renderer  | 模型与账户体验（Model & Account Experience）                        | Provider Settings、Model Selector、套餐状态/购买、套餐用量界面                                          |
| Renderer  | 扩展体验（Extension Experience）                                    | Plugin/Skill/MCP 等扩展设置、市场与导入入口                                                             |
| Renderer  | 浏览器与开发工作台体验（Browser & Workbench Experience）            | Browser、File、Terminal、Git/Diff 产品界面                                                              |
| Renderer  | 办公套件与计算机操作孵化（Office Suite & Computer Use Incubation）  | PDF/Office 预览与编辑路线图、Computer Use 任务体验、人工接管与安全确认                                  |
| Renderer  | 自动化体验（Automation Experience）                                 | 定时自动化、闲时任务与 Bot 配置/历史界面                                                                |
| Renderer  | UI 平台（UI Platform）                                              | 设计系统、主题、国际化、响应式、Settings/Onboarding                                                     |
| Renderer  | 数据洞察与反馈体验（Insights & Feedback Experience）                | App Usage 图表、Feedback 入口、Resource Manager（资源管理器）展示                                                     |
| Host      | 账户与权益（Account & Entitlements）                                | OAuth/Credential、Plan Identity、Start/Coding/Team Plan、支付、远端 quota/monitor                       |
| Host      | 扩展管理与同步（Extension Management & Sync）                       | Plugin 安装升级、资源贡献、跨本地/远程同步                                                              |
| Host      | 浏览器与计算机操作平台（Browser & Computer Use Platform）           | BrowserView/WebContentsView、CDP backend、Computer Use Helper 生命周期、可信 broker、系统观察与输入执行 |
| Host      | 工作区与交付（Workspace & Delivery）                                | workspace identity、Local/Remote Host、手机远控、continuous/replayable                                  |
| Host      | 工作台服务（Workbench Services）                                    | File/Terminal/Git 服务                                                                                  |
| Host      | 自动化与渠道运行时（Automation & Channel Runtime）                  | scheduler、automation record、off-peak、Bots、第三方渠道                                                |
| Host      | 客户端平台（Client Platform）                                       | Electron 生命周期、客户端更新、Feedback ticket 与诊断包                                                 |
| Host      | 数据与可观测性（Data & Observability）                              | App Usage bridge、产品埋点、Conversation telemetry、ARMS、性能可靠性、日志与进程监控                    |
| ZCode CLI | 智能体核心（Agent Core）                                            | runtime 装配、turn 状态机、上下文、memory、compact、stream recovery、goal/target、故障收口              |
| ZCode CLI | 对话运行时（Conversation Runtime）                                  | session lifecycle、input admission、CLI queue、event journal、ProductProjection、fork/rewind            |
| ZCode CLI | 模型能力（Model Capabilities）                                      | provider runtime、目录能力、token 预算、多模态、推理与工具能力                                          |
| ZCode CLI | 工具运行时与安全（Tool Runtime & Safety）                           | 内置工具、调度、权限、模式策略、工具产物                                                                |
| ZCode CLI | 多智能体（Multi-Agent）                                             | Subagent profile、child runtime、交互协调与后台任务                                                     |
| ZCode CLI | 扩展运行时（Extension Runtime）                                     | MCP、Skill、Hooks、Commands、Memory resources                                                           |
| ZCode CLI | 浏览器运行时（Browser Runtime）                                     | Browser Use Plugin、Node REPL/Playwright、Headless backend                                              |
| ZCode CLI | 用量可观测存储（Usage Observability）                               | model/turn/tool usage 事实、SQLite 30 天保留与 App Usage SQL 聚合                                       |
| 基础设施  | 构建与发布工程（Build & Release Engineering）                       | GitLab pipeline、跨平台构建、打包签名、公证、制品、CDN、灰度/稳定发布                                   |
| 基础设施  | 测试自动化平台（Test Automation Platform）                          | Desktop/CLI E2E harness、capture/replay、跨平台执行、故障注入、用例准入与晋级                           |
| 基础设施  | 质量数据与工程治理（Quality Intelligence & Engineering Governance） | E2E 报告、覆盖率、质量趋势、静态门禁、工程性能与失败制品                                                |

## 套餐、App Usage 与可观测性边界

```text
Renderer
  套餐状态/购买 UI ─────────────> Host Subscription & Billing
  套餐用量 UI <────────────────── Host Plan Quota & Monitor <── Coding / Team Plan backend
  Start Plan UI <──────────────── Host Start Plan balance       （不走 monitor）

  App Usage Dashboard
          ^
          | snapshot
Host      |
  App Usage Protocol Bridge       Product Telemetry / ARMS / Logs
          ^                                  |
          | usage/stats                      `--> 外部数据与诊断后端
ZCode CLI |
  App Usage SQL Aggregation
          ^
          |
  model_usage / turn_usage / tool_usage SQLite（30 天）
          ^
          |
  Model / Turn / Tool lifecycle facts
```

- Personal Coding Plan、Team Plan、Start Plan 是三套不同 entitlement 身份，必须拆成独立节点。
- Start Plan 使用 OAuth zcode JWT 与 balance/daily quota；它不使用 Coding Plan monitor API。
- Team Plan 使用 organization/project/project-key 隔离，不能退化为个人 Coding Plan 的显示标签。
- Plan Quota & Monitor 是远端商业套餐数据；失败时不得回退 App Usage。
- App Usage 是本地产品使用统计。权威源是 ZCode CLI 默认
  `~/.zcode/cli/db/db.sqlite` 中独立语义的 `model_usage`、`turn_usage`、`tool_usage` 表，
  经 `usage/stats` 协议提供给 Host 和 Renderer；它不是计费账本。
- `/report` 产品埋点、ARMS/RUM、Conversation telemetry、日志基础设施和 App Usage 是不同通道，
  不能再合并成一个 `telemetry` 或 `usage-quota` 节点。

## 智能体核心与对话运行时边界

智能体核心不再压缩成 Turn、Context、Compact、Session 四个节点。ZCode CLI 内至少要区分：

```text
Agent Core
  Runtime Bootstrap
  Turn Orchestration
  Context Assembly
  Memory Recall & Write
  Context Compaction
  Model Step / Streaming Recovery
  Goal / Target Continuation
  Runtime Fault Recovery

Conversation Runtime
  Session Lifecycle & Resume
  Input Admission / Queue / Steering
  Command ACK / Dedupe / Recovery
  Session Event Journal
  ProductProjection
  Branch / Retry / Rewind
  Session Store
```

- Agent Core 负责一轮工作如何执行；Conversation Runtime 负责多轮产品状态如何接纳、持久化、投影与恢复。
- Model Capabilities 提供模型目录、limits、modalities 与 provider options；模型步骤的流式顺序、背压和 durable event 收口属于 Agent Core。
- Tool Runtime 拥有 registry/scheduler/executor/permission；Agent Core 只消费工具生命周期结果继续 turn。
- Extension Runtime 拥有 MCP/Skills/Hooks/Memory resource 的发现和加载；Agent Core 拥有它们如何进入上下文与 turn。
- Multi-Agent 拥有 child runtime 和 broker；每个 child 内部仍复用 Agent Core，但 raw child 事件不得直接污染父会话投影。

## 模型能力边界

模型能力是独立核心能力，不归属于智能体核心，也不与账户权益合并。它同时向运行时和多个产品入口提供模型事实：

```text
模型供应商注册表（Provider Registry）
               |
               v
模型目录与能力元数据（Model Catalog & Capabilities）
        |              |                 |
        |              |                 +--> 推理与工具能力（Reasoning & Tool Capabilities）
        |              +--------------------> 多模态能力（Multimodal Capabilities）
        +-----------------------------------> 上下文与输出预算（Context & Output Limits）
               |
               v
模型选择器（Model Selector）
        |
        +--> 发送消息 / 当前会话（Composer / Conversation）
        +--> 子智能体配置（Subagent Profiles）
        +--> 定时自动化（Scheduled Automation）
        +--> 闲时任务、机器人（Off-Peak / Bots）

上下文与输出预算 ──> 模型运行时（Model Runtime）
        |
        +────────────> 上下文压缩与记忆（Compact & Memory）
```

- 模型目录拥有 `contextWindow`、`maxOutputTokens`、输入输出模态、reasoning、tool call 和 structured output 等能力事实。
- `contextWindow - maxOutputTokens` 共同决定输入预算和 compact 阈值；模型输出上限也进入 provider adapter 请求。
- 目录 schema 可以描述 text、image、video、audio、PDF 模态；当前 Agent 请求链已对 image、video 与 PDF 做能力 gating，audio 仍不是已交付的输入链路。能力图记录“模型目录声明”和“模型/provider wire 的有效能力”两层边界，不把目录声明误写成已经完整落地的音频运行时支持。
- 模型选择器可以复用候选构建和 UI 组件，但各入口的草稿与提交状态必须隔离：会话选择写当前 runtime / projection，自动化写 automation record，Subagent 写 profile / override。
- OAuth、Credential、Coding Plan、Usage 和 Quota 影响 provider 可用性与额度，但由“账户与权益（Account & Entitlements）”独立维护，通过关系边连接模型能力，不与模型目录或模型运行时共用权威状态。

## Office 与 Computer Use 孵化边界

Office 与 Computer Use 是跨层产品域，但不新增第四个产品运行层。Renderer 拥有预览、编辑、操作轨迹和接管体验；Host 拥有文件/转换服务与系统级 CUA 权限主体；ZCode CLI 通过 Document Skills 和 Computer Use MCP 执行 Agent 意图。

```text
Renderer
  Office Preview / Editor（PDF、DOCX/DOC、XLSX read-only current；native editing/PPTX preview planned）
  Computer Use Task / Takeover UX（permission entry current；control UX planned）
                    |
                    | intent / projection / workspace-scoped IO
                    v
Host
  File Service + Office Document Service（planned）
  Computer Use Helper Lifecycle + Trust Broker + Surface/Input Backend（macOS beta）
                    ^
                    | ZCode Protocol / per-server MCP broker credentials
                    |
ZCode CLI
  Document Skills（DOCX/PDF/PPTX/XLSX current）
  Computer Use MCP Integration（current beta）
```

- 当前 Office 产品基础是 PDF、DOCX/DOC、XLSX 的只读 Preview Pane 和官方 DOCX/PDF/PPTX/XLSX Document Skills；这不等于已经具备 Office 原生编辑器、批注/修订或 PPTX 原生预览。
- 未来 Office 原生 UI 的解析、转换、保存和版本冲突处理先保留在 Host Workbench Services 边界，Renderer 不直接引用 Node、LibreOffice 或本地路径实现。
- 当前 Computer Use 是 macOS/Windows desktop-local、显式 opt-in/kill switch 的内部 beta。签名 Helper、peer/token 校验、权限和输入执行失败时必须 fail closed。
- 手机 Web 只能经 shared-host attachment 复用桌面已存在的 Local Host；SSH/WSL/Docker 或 mobile remote Host 不得另起本地 Computer Use Helper。
- 能力图用节点 scope 区分“当前（Current）”“孵化（Incubating）”“规划（Planned）”。

## 2026-08 当前能力事实补充

本次更新把近期已落地的细粒度能力纳入图谱；它们仍遵循 Renderer → Host/transport → CLI runtime 的权威状态边界。

| 能力                      | 当前事实                                                                                                                                         | 图谱边界                                                                                           |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Office 文件预览           | Preview Pane 已支持 PDF、DOCX/DOC、XLSX（只读、工作区文件服务取字节）；原生编辑、保存、批注和修订仍是规划                                        | 预览连 `file-service`；未来 Office Document Service 只承载原生编辑/转换路线                        |
| 视频输入与已发送媒体      | Composer 可附加 image/video，模型能力与 provider wire 共同决定是否可发送；已发送媒体以有序 gallery/视频预览展示，音频输入仍未交付                | 媒体预览只消费安全的 local/remote preview，不把附件草稿或媒体状态写入 relay                        |
| 本轮 Hook 摘要            | 仅真实 client-visible Hook 执行显示 Anchor/Popover 摘要，内容为来源、状态、耗时等安全事实                                                        | 从 ProductProjection 投影到 desktop-continuous 与 web-remote-replayable，不暴露命令/路径等敏感详情 |
| MCP 设置与官方 Server MCP | 设置页显示本地化 initialize/tools/list 诊断并按 `pluginId` 归属；官方 Server MCP 单独处理 auth/quota/unavailable，不能把广告能力当作 entitlement | 诊断属于 Renderer 设置投影；凭据、配额和请求状态仍由 Host/账户权益维护                             |
| 浏览器 Tab 生命周期       | Embedded Browser 有 32-tab 硬上限与进程内生命周期；`open` 默认复用 agent-owned 同站点 Tab，找不到候选才新建，`tabs.new` 语义不变                 | 复用/上限是 Browser runtime + Host 宿主事实，不新增 task-end 清理或跨进程持久化                    |
| `/plan` 快捷入口          | 空 `/plan` 只切换 Plan Mode；带任务文本时以 compare-and-set 方式切换并提交；附件场景拒绝 shortcut                                                | 这是 Composer/Commands 的 UI intent，不新增协议字段、持久化事件或第二份输入队列                    |

## 权威状态边界

```text
UI intent
   |
   v
Host service / transport
   |
   v
workspace CLI command inbox
   |
   v
Agent runtime + ProductProjection
   |
   +---- desktop-continuous ------> Desktop UI
   |
   `---- web-remote-replayable ---> Mobile UI
```

- CLI runtime / ProductProjection 是 conversation 正文和运行态的权威源。
- Task SQLite index 只拥有任务列表元数据，不拥有 session 正文。
- Desktop Main 和外部 relay 只做调度、配对和数据透传，不拥有 task/session/queue/snapshot 业务状态。
- `workspaceIdentity?.trim() || workspacePath` 用于身份隔离；`workspacePath` 用于文件和命令执行。
- 共享 UI、字段名或选项来源不代表共享草稿状态和提交副作用。

## 维护方式

新增或修改能力节点时：

1. 先确认节点的用户语义、权威状态和提交落点；
2. 先判断能力属于 Renderer / Host / ZCode CLI 运行时，还是只构建、验证、度量、发布产品的工程基础设施，再放入唯一主要能力群；
3. 只添加有明确语义的跨节点关系；
4. 如果只是测试依赖或静态可达关系，不进入产品图；
5. 涉及 desktop/mobile、local/remote 时，明确 `clientMode`、`deliveryKind` 和 workspace identity 边界。
