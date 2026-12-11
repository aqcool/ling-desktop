# Ling 工程目录与运行边界

## 当前职责

- `apps/desktop` 负责 Electron 进程、窗口与打包。Renderer 复用 `packages/ui`，通过服务访问窗口所属的 Host。
- `packages/runtime` 是桌面 Pi 运行时。入口为 `workspace/src/desktop.ts`，Pi SDK 适配位于 `src`，会话、协议和存储由各子包负责。桌面构建不加载 `tools/zcode-cli`。
- `plugins` 存放桌面插件及其配套资源，公开接口位于 `packages/plugin-api`。目录名允许与发布名不同，插件 ID、安装记录和分发包内路径保持不变。
- `tools/zcode-cli` 保留独立的命令行工具及构建入口。其他现有服务、共享包保留在 `packages`。

## 预留目录

移动端、手机连接插件、跨端协议、自研 Pi 扩展和 Skills 在有实现之前只含 README，不注册运行入口，不参与打包。未来的 Pi 扩展遵循 Pi SDK 的加载和信任机制，桌面插件继续使用现有 UI 插件接口。

手机连接的目标是操作桌面已有会话。下图中虚线表示规划中的接口。Host 负责路由，桌面运行时拥有会话和执行队列。手机不创建独立运行时，不提供远程开发入口。可选中继在仓库外部署，只转发加密流量。

```mermaid
sequenceDiagram
    participant UI as 桌面 UI
    participant M as apps/mobile
    participant L as plugins/mobile-link
    participant H as 桌面 Host
    participant P as packages/runtime
    UI->>H: 提交消息
    M-->>L: 配对后发送会话请求（packages/protocol）
    L-->>H: 转交获授权的操作
    H->>P: 路由至已有会话
    P->>H: 返回执行事件
    H->>UI: 更新会话
    H-->>L: 返回授权范围内的事件
    L-->>M: 同步会话
```

## 验收

1. 根目录冻结锁文件安装可以解析所有 workspace 引用。预留目录不产生依赖或可执行包。
2. 桌面开发、类型检查、打包和 E2E 从新路径加载。Pi 构建图包含 SDK，排除旧 CLI 入口、循环和工具注册表。
3. 桌面会话可首发消息，UI 插件可创建草稿。浏览器及文档插件可从新目录打包，运行时仍能按原 ID 找到资源。
