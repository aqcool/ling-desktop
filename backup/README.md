# Ling Desktop

<div align="center">
  <img src="public/logo/icons/1024x1024.png" alt="LING" width="128" height="128" />
</div>
<p align="center">
  简体中文
</p>

Ling 是基于 Pi 的桌面客户端，沿用 Ling 的界面和 UI 插件机制。React Native 移动端尚在规划中。

桌面端与 Server 从 0.1.3 开始使用 Pi 任务标识和 v5 模型配置同步。首次连接旧设备时，先在远程设备设置中确认升级。旧任务和主题偏好可继续使用。

## 初始化

准备 Git、[Node.js 24](.nvmrc) 和 [pnpm 10.33.2](package.json)。在仓库根目录安装依赖。

```bash
pnpm install --frozen-lockfile
```

桌面开发会自动准备 [Pi 运行时](packages/runtime/)。可用 `pnpm prepare:desktop-runtime` 单独验证桌面资源，或用 `pnpm build` 构建工作区。

## 开发与运行

### 桌面版

```bash
pnpm dev:desktop

# 使用测试环境
pnpm dev:desktop:test
```

`pnpm dev:desktop` 默认等同于 `pnpm dev:desktop:prod`，使用生产服务配置。启动脚本会准备本地运行资源、构建桌面 Agent，再启动 Electron 和源码监听。

需要独立开发数据目录时，可设置 `LING_DATA_BASE_DIR`。例如在 macOS / Linux 中：

```bash
LING_DATA_BASE_DIR="$HOME/.ling-dev-home" pnpm dev:desktop:test
```

### 远程功能（SSH、Docker、Windows 上的 WSL）

面向 Linux 先执行 `pnpm prepare:remote-assets:linux`，再执行 `pnpm dev:desktop`。选择「本地下载后上传」使用本地校验过的发行包。正式打包时会带入已准备的本地发行包。也可以通过 `LING_REMOTE_ASSET_CDN_BASE_URL` 指定自己的版本发布根目录，默认不访问外部发行源。

[远程 Pi](docs/architecture/pi-remote.md) 由目标机器运行。模型配置同步不包含登录态、API Key 或认证请求头。请单独配置远端 Pi 授权，并同时升级桌面和 Server。

### 服务端开发

使用 `pnpm dev:server` 启动 [HTTP 服务端](packages/server/)。本地桌面开发只需运行 `pnpm dev:desktop`。

### Server CLI

```bash
pnpm --filter @ling/server-cli build
node packages/ling-server-cli/dist/server-cli.js --version --json
```

### UI Plugin 开发

参见 [UI Plugin：能力、API 与调试](docs/plugins/ui-plugin.md)，从 Excalidraw 的画布协作示例开始，了解插件安装更新、页面 API 和宿主联调入口。

**向 `ling-plugins` 提交插件 PR 时，必须在 PR 模板中声明是否为 UI Plugin，并填写插件名称。** 判断标准见[提交 PR 时声明插件类型](docs/plugins/ui-plugin.md#提交-pr-时声明插件类型)。

## 配置

服务地址使用内置默认值，需要覆盖时设置环境变量或使用本机的 `.env.local`。Desktop 的开发环境通过 `dev:desktop:test` / `dev:desktop:prod` 选择。

| 配置                                | 用途                                             |
| ----------------------------------- | ------------------------------------------------ |
| `LING_DATA_BASE_DIR`                | 应用数据基目录，数据写入其下的 `.ling/`          |
| `LING_SERVER_WORKSPACE`             | Web 后端的工作区路径                             |
| `LING_BUILTIN_PROVIDER_CONFIG_FILE` | 本地 Provider 配置文件路径；未设置时使用内置配置 |

运行时变量可在启动命令的环境中显式设置。

## 打包

服务端构建时根据已安装的生产依赖生成 `THIRD-PARTY-NOTICES.md`，随产物分发。

### 桌面版

```bash
pnpm bundle:desktop
```

默认构建当前平台，输出到 `apps/desktop/dist/`。打包目标见 [Electron Builder 配置](apps/desktop/electron-builder.config.js)。

### 远程服务端资源

```bash
pnpm prepare:remote-assets

# 仅准备 Linux 资源
pnpm prepare:remote-assets:linux
```

CLI 打包从目标 Node 发行包中提取运行时和许可。可选的搜索工具目录为 `node_modules/.cache/ling-server-cli/tools/<目标平台>/`。Windows 发行还需要该目录下的 `runtime-host/ling-runtime-host.exe`。Windows 本地运行可通过 `LING_RUNTIME_HOST_PATH` 指定已有的 Job host。

## 仓库结构

| 目录                                                                                                                    | 职责                                      |
| ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| [`apps/desktop`](apps/desktop/)                                                                                         | Electron 主进程、Host、预加载、渲染与打包 |
| [`packages/runtime`](packages/runtime/)                                                                                 | Pi SDK、会话执行与工作区协调              |
| [`packages/ui`](packages/ui/)                                                                                           | React 组件、hooks 与 Zustand 状态         |
| [`packages/services`](packages/services/)                                                                               | 业务服务与持久化                          |
| [`packages/shared`](packages/shared/)、[`packages/rpc`](packages/rpc/)、[`packages/client`](packages/client/)           | 桌面协议、RPC 框架和客户端 SDK            |
| [`packages/provider`](packages/provider/)、[`packages/provider-node`](packages/provider-node/)                          | 模型服务商配置与 Node 适配                |
| [`packages/server`](packages/server/)、[`packages/ling-server-cli`](packages/ling-server-cli/)                          | 服务端与独立启动工具                      |
| [`packages/plugin-api`](packages/plugin-api/)、[`plugins`](plugins/)                                                    | 桌面插件 SDK、插件与共用资源              |
| [`scripts`](scripts/)、[`docs`](docs/)                                                                                  | 工程脚本、文档和第三方声明                |
| [`apps/mobile`](apps/mobile/)、[`plugins/mobile-link`](plugins/mobile-link/)、[`packages/protocol`](packages/protocol/) | 预留的 RN 客户端、桌面连接插件和跨端协议  |
| [`extensions`](extensions/)、[`skills`](skills/)                                                                        | 预留的自研 Pi 扩展和技能                  |

- `apps/mobile`、`plugins/mobile-link`、`extensions/`、`skills/` 当前仅作目录预留。

## 项目许可

项目采用 [Apache-2.0](LICENSE) 许可。
