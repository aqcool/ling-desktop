# 桌面产品范围

桌面端保留本地 Pi 会话、UI 插件宿主，以及暂留不推进的 SSH、WSL、Docker、Server 工作区连接。

移除普通 Web 前端（`packages/web`）、只读会话分享（`packages/web-share`、`packages/share-ui`）、遗留 Android 工程（`packages/android`）以及与桌面核心无关的实验/辅助包（`packages/formal-proof`、`packages/stream-animate`）。移除手机远控及其配对、Relay 和移动端会话入口。移除聊天渠道 Bot 的设置、消息回调和主动投递。移除面向用户的定时自动化、手动触发和 Cron 模型工具。移除智谱闲时任务的入口、取票、任务认领与派发，以及 OffPeakCreate 和 OffPeakList 工具。移除 Computer Use（`packages/ling-cua`）桌面操控模块及其入口。移除动态工作流与已保存工作流（Dynamic Workflow / Saved Workflows）的 UI、设置、侧栏、运行时入口与工具，不再在侧栏或设置中展示工作流入口。

旧会话、项目和任务数据库保留。升级不会清除已保存的设备、Bot、定时、闲时任务和历史工作流的数据。在新版本中，这些配置没有执行入口，定时任务不再被认领。历史会话可继续在桌面查看。

新建任务索引库不再创建定时和闲时任务表。已有任务索引库打开时接受精简前已发布的初始化迁移校验值，不重跑初始化、不改迁移账本、不删旧表；未知校验值仍阻止启动。验收覆盖旧账本打开、已有任务与退役表内容保留，以及未知校验值被拒绝。

```mermaid
flowchart LR
  A[桌面会话] --> H[窗口 Host]
  H --> P[本地 Pi 会话]
  H --> R[SSH、WSL、Docker、Server 暂留]
  A --> U[UI 插件宿主]
```

验收时验证默认工作区可交互，侧栏没有自动化、工作流、远控和 Bot 入口。已有定时任务不会唤醒执行。服务器的 Bot 回调路径不再注册，旧手机客户端无法建立新的配对或会话连接。本地 Pi 发消息前核对内置工具列表。默认工作区不出现闲时任务、CUA 或工作流入口，历史会话仍可读取。

## 本地桌面 Agent

本地桌面主对话进程启动时即绑定 Pi，独立于桌面提示词的灰度设置。首发、普通发送、编辑重试、排队提升、插件代发、目标续跑和压缩复用所绑定的执行器。UI 和历史输入中的运行时标记没有执行权限。命令派发及 Pi 执行失败由原有回执、终态和取消事件报告。

Pi 决定模型请求、工具、扩展、上下文和对话历史。本地对话采用首条输入作为初始标题，保留手工改名。Agent 命令和生命周期钩子使用 Pi 扩展，旧运行时独立的记忆模型请求退出本地对话。桌面通信沿用 V4 命令、会话索引、消息与工具投影。窗口 Host 管理进程、工作区和任务组织，CommandInbox 按原次序接纳、取消和提升输入。UI 插件宿主继续提供沙箱、权限、资源和桌面接口，插件提交的对话输入经过同一 Host 和队列。独立 CLI 和现有 Server 工作区有自己的进程入口。

Pi 从 `SessionManager` 的活动分支生成模型上下文。桌面只为已接纳的新输入提供附件、引用和插件页面状态。模型请求使用 Pi 完成扩展处理后的消息。桌面从已发送请求和 SDK 的模型、工具、压缩事件产生 V4 投影。扩展的请求级变换只影响本次请求。文件的原生消息和压缩锚点作为恢复依据，桌面记录保存行身份和原始显示文本。历史会话保持工作区身份与原会话 ID。

```mermaid
sequenceDiagram
  participant U as 桌面 UI 或 UI 插件
  participant H as 窗口 Host
  participant Q as V4 与 CommandInbox
  participant P as Pi SDK
  U->>H: 提交输入
  H->>Q: 路由到启动时已绑定 Pi 的进程
  Q->>P: 派发已接纳输入
  P->>P: 加载活动分支并运行原生模型、工具、扩展和压缩
  P-->>Q: 发送模型、工具和压缩事实
  Q->>Q: 持久化并发布桌面投影
  Q-->>U: 桌面实时投影
```

验收覆盖无旧标记的首发和续聊、重新打开或恢复队列、原生工具结算、取消、分叉、Plan 只读、压缩以及 UI 插件能加载和使用原宿主接口。迁移和旧历史读取保留已有工作区键与会话 ID。

## 独立 Pi 进程

本地桌面通过 Electron Node 启动独立的 `pi.cjs`。开发、桌面打包和 E2E 从同一个入口构建，不解析独立 CLI 的命令、配置文件或入口，也不从用户目录回退到历史 Agent。入口缺失时报告缺失并停止启动。服务端和独立命令行仍使用自己的启动方式。

`packages/runtime` 拥有 Pi SDK 会话、扩展、模型请求和工具生命周期。工作区进程在创建时注入此执行器。存储准备 Worker 必须在关闭数据库、发完就绪帧后以成功状态退出。Host 同时确认就绪帧和退出码，再启动会话。共享的 V4 传输、命令准入、权限交互、历史记录与投影由 `packages/runtime/workspace` 提供。桌面构建不包含独立 CLI 的主循环和内置工具注册表。内置插件及其离线资源从 `plugins` 构建，保留 UI 插件的注册、沙箱、授权、宿主 API 和原有界面。插件提交仍走同一会话队列。

```mermaid
sequenceDiagram
  participant U as UI 与 UI 插件
  participant H as 窗口 Host
  participant W as 工作区进程
  participant P as Pi SDK
  H->>W: 按 workspaceKey 启动 pi.cjs，等待存储就绪
  U->>H: 提交会话命令
  H->>W: V4 stdio，原命令 ID 与工作区身份
  W->>W: CommandInbox 串行准入，复用命令回执
  W->>P: 在当前 owner 和 lease 下恢复分支并执行
  P-->>W: 模型流、工具终态、原生分支记录
  W-->>H: 拒绝过期 run，持久化并发布 V4 投影
  H-->>U: desktop-continuous 更新
```

验收在没有 `tools/ling-cli` 源码和构建产物的环境中完成桌面构建、首发、续聊、原生工具执行与 UI 插件启动。检查构建依赖图中没有 CLI、TUI、旧模型循环和旧工具注册入口。存储准备与正常执行使用同一版本的进程，原会话和索引不做迁移。
