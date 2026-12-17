# Message Flow（当前事实）

## 主链路

```text
ConversationComposer / SessionPane
  │ createSession | sendText | other V4 command
  ▼
agentConversationTransport
  ▼
Host: sendConversationCommandV4
  ▼
workspaceKey 对应的 Pi 进程
  ├─ command inbox 裁决
  ├─ core 执行
  └─ ProductProjection 更新
       │ snapshot / delta
       ▼
SessionDataLayer
  ▼
ConversationProjectionStore
  ▼
ConversationTimeline / Composer / StatusPanel
```

UI 不调用旧 `sendPrompt()` 构造聊天状态，也不从 legacy task event 拼消息。`ILingTaskService` 仍可服务列表、元数据或过渡兼容面，但不是 V4 conversation 正文事实源。

## 输入时序

```text
UI          Host             CLI inbox        Core/Projection
 | command   |                  |                    |
 |---------->| forward          |                    |
 |           |----------------->| validate/CAS       |
 |           |<-----------------| ACK                |
 |<----------|                  |                    |
 |           |                  |----execute-------->|
 |           |                  |<---events----------|
 |<========== snapshot/delta from conversation topic |
```

ACK 与 projection 是两条不同语义：ACK 回答“命令是否被接纳/拒绝”，projection 回答“产品状态现在是什么”。UI 最终必须以后者收敛。

## 多端交付

- 桌面：`desktop-continuous`，直接订阅 live topic；断线后按 seq 恢复。
- 手机远控：`web-remote-replayable`，经 shared-host attachment 订阅同一 Host/CLI，并保留 gap/snapshot 恢复。
- relay 与 Electron main 只做鉴权、配对、心跳、frame 透传和 attachment 调度，不拥有 conversation 状态。

```text
mobile /remote
  -> relay
  -> Electron main
  -> existing Host attachment
  -> existing workspace CLI
```

## SSH Remote Source 路由

SSH remote workspace 由窗口唯一 Host 内的 registry 路由；Main 只转发连接控制请求和端口，不改变 V4 conversation 事实链：

```text
remoteSessionId A -- attachment A --┐
                                    ├-> Window Host / RemoteConnectionRegistry
remoteSessionId B -- attachment B --┘
                                    -> remoteHostKey 对应的 one SSH connection / ling-server
                                    -> workspaceKey A/B 对应的独立 CLI/runtime
```

每个 attachment 都携带独立 `attachmentId` 和可信 `clientMode`。Renderer reload 只替换对应
desktop attachment；`DetachServicePort` 只释放一个逻辑 workspace 的 RPC/订阅，不销毁窗口 Host 或仍被使用的 SSH connection，
也不会把手机 replayable 恢复语义带入桌面 continuous 链路。

## 关键入口

| 层                  | 当前入口                                                                   |
| ------------------- | -------------------------------------------------------------------------- |
| UI pane             | `packages/ui/src/conversation/pane/SessionPane.tsx`                                       |
| UI transport        | `packages/ui/src/transport/agentConversationTransport.ts`                         |
| UI projection       | `packages/ui/src/sessions/sessionDataLayer.ts`、`packages/ui/src/sessions/conversationProjectionStore.ts` |
| Host service        | `packages/services/src/ling-agent/lingAgentService.ts`                   |
| V4 schema           | `packages/shared/src/ling-protocol-v4/`                                   |
| CLI gateway/reducer | `packages/runtime/workspace/src/ling-protocol-v4/`                 |
| Desktop host        | `apps/desktop/src/host/index.ts`                                       |

## 助手文件预览

普通回复和折叠的历史回复共用预览逻辑。Markdown 和 HTML 预览以所在轮次的文件变更为准。会话面板持有按会话、日志代次、轮次目标和变更状态隔离的请求缓存，预览只持有显示所需的路径。组件重绘或开关任务监控时，新建的同值目标对象不构成新请求。撤销后立即隐藏对应预览，切换目标后忽略旧请求返回的结果，版本过期沿用有限重试。

```text
轮次标题行的 rowId、entityId 和变更状态 → 会话面板查询或复用缓存
    → 当前目标的路径 → 预览卡片重绘（目标未变，结束）
```

桌面 E2E 验收在隔离目录中执行，无需连接模型。准备已完成的会话，最后一轮助手正文含工作区 Markdown 或 HTML 链接，至少一条路径没有变更。重新打开会话，等正文出现，悬停任务监控入口并打开，悬停工具记录，再反复收起和打开监控栏。验证聊天区和监控栏仍响应点击，未变更的路径不显示卡片，已变更的路径保留卡片。相同轮次的缓存结果返回后，预览不再连续触发读取。切换到其他轮次或撤销时重新按投影判定。

### 本地桌面空草稿与任务归属

本地桌面带稳定会话 ID、无首条输入的普通新任务只预热 Pi。Host 在该连接的会话归属中暂存项目选择与目录，供附件、技能和运行时使用。预热失败、放弃草稿或连接销毁均不写任务或创建回执。远程、受管 worktree、显式执行目录、携带首发输入和旧版无 ID 请求沿用原创建流程。

```mermaid
sequenceDiagram
    participant UI as 桌面
    participant H as Host
    participant I as 任务索引
    participant P as Pi
    UI->>H: createSession（空草稿）
    H->>P: 预热并提供项目目录
    P-->>H: 创建结果
    alt 放弃草稿
        UI->>H: deleteSession
        H->>P: 释放预热会话
    else 首次提交
        UI->>H: sendText 或目标输入
        H->>I: 按原创建命令和会话 ID 校验并预留归属
        H->>P: 提交输入
        P-->>H: 接收结果
        H->>I: 明确拒绝时撤销未落地的预留，结果未知时保留待核对
        P-->>I: 经 Host 同步正式会话事实
    end
```

输入框负责发送和停止按钮的提示状态。两种操作沿用同一个按钮和受控气泡，切换操作时清除上一操作的提示，发送快捷键提示只作用于发送。桌面验收覆盖首条消息从提交、运行到回复结束，全程无 Tooltip 受控状态切换告警。

验收时连续新建、切换项目和关闭空白草稿不增加任务行或创建回执。首次提交沿用预热时的项目，重试不重复创建。对账只读会话 ID、待处理动作和标题，仍核对未完成的预留。空预留不作为展示数据，正式任务的异常元数据仍告警。
