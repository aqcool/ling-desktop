# Ling Desktop

<div align="center">
  <img src="public/logo/icons/1024x1024.png" alt="LING" width="128" height="128" />
</div>
<p align="center">
  <a href="https://applink.feishu.cn/client/chat/chatter/add_by_link?link_token=47ag983c-8fcb-4d6d-814b-5395193a712c&amp;qr_code=true">飞书社群</a> ·
  <a href="https://discord.gg/z9aBcQXZQ3">Discord</a>
</p>
<p align="center">
  简体中文
</p>

Ling 是基于 Pi 的桌面客户端，沿用 Ling 的界面和 UI 插件机制。React Native 移动端尚在规划中。

## 更新

- **2026-11-23**：更新至 Ling v4.0.0 版本。
- 2026-11-12：更新至 Ling v3.18.2 版本。
- 2026-11-12：更新至 Ling v3.18.1 版本。
- 2026-11-11：更新至 Ling v3.18.0 版本。
- 2026-11-03：更新至 Ling v3.17.2 版本。
- 2026-10-30：更新至 Ling v3.17.1 版本。
- 2026-10-29：更新至 Ling v3.17.0 版本。
- 2026-10-19：更新至 Ling v3.16.2 版本。
- 2026-10-16：更新至 Ling v3.16.1 版本。
- 2026-10-16：更新至 Ling v3.15.4 版本。
- 2026-10-10：更新至 Ling v3.15.1 版本。
- 2026-9-23：更新至 Ling v3.14.3 版本。

## 初始化

准备 Git、Node.js **24.14.0** 和 pnpm **10.33.2**，版本以 [mise.toml](mise.toml) 为准。以下开发和打包命令均在仓库根目录执行。

```bash
pnpm bootstrap
```

`pnpm bootstrap` 安装 workspace 依赖、准备桌面本地运行资源，再执行 `build:bootstrap`。

[桌面端](apps/desktop/) 独立构建 [Pi 运行时](packages/runtime/)。

根据需要选择其他初始化或构建入口：

| 命令                           | 用途                                                              |
| ------------------------------ | ----------------------------------------------------------------- |
| `pnpm install`                 | 安装依赖                                                          |
| `pnpm prepare:desktop-runtime` | 准备桌面本地运行资源                            |
| `pnpm prepare:remote-assets`   | 单独准备远程运行资源                                              |
| `pnpm bootstrap:with-remote`   | 初始化依赖、本地与远程资源，并串行构建相关包；跳过桌面应用 bundle |
| `pnpm build`                   | 递归执行各 workspace 包的构建脚本，包括包内的资源准备步骤         |

默认 `bootstrap` 跳过远程资源准备，适合本地桌面开发。使用远程工作区或验证远程发行资源时，再运行对应准备命令。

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

### 远程功能（SSH/WSL）

先执行 `pnpm bootstrap:with-remote` 准备远程资源（mock-cdn），再 `pnpm dev:desktop`；连接远程项目时资源选择「本地下载后上传」。开发态资源取自本地 `apps/desktop/mock-cdn` 和本地构建产物，经 SFTP 上传到远程，不访问 CDN。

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

| 配置                                 | 用途                                             |
| ------------------------------------ | ------------------------------------------------ |
| `LING_DATA_BASE_DIR`                | 应用数据基目录，数据写入其下的 `.ling/`         |
| `LING_SERVER_WORKSPACE`             | Web 后端的工作区路径                             |
| `LING_BUILTIN_PROVIDER_CONFIG_FILE` | 本地 Provider 配置文件路径；未设置时使用内置配置 |

运行时变量可在启动命令的环境中显式设置。随客户端发布的默认配置见 [客户端默认配置](docs/ui/settings-community-link-config.md)。

## 打包

构建时根据生产依赖生成 `THIRD-PARTY-NOTICES.md`，随产物分发。

### 桌面版

```bash
pnpm bundle:desktop

# 指定目标平台与 CPU 架构
pnpm bundle:desktop -- --os win --arch x64

pnpm bundle:desktop -- --help
```

默认目标为 macOS arm64，默认输出目录为 `apps/desktop/dist/`。`--os` 支持 `mac`、`win`、`linux`，`--arch` 支持 `x64`、`arm64`；实际打包与签名需要目标平台对应的工具和配置。

安装：双击打开产物 DMG，将 Ling 拖入"应用程序"。本地构建未签名，首次打开若被 macOS 拦截，执行：

```bash
sudo xattr -rd com.apple.quarantine /Applications/Ling.app
```

### 远程服务端资源

```bash
pnpm prepare:remote-assets

# 仅准备 Linux 资源
pnpm prepare:remote-assets:linux
```

## 仓库结构

| 目录 | 职责 |
| --- | --- |
| [`apps/desktop`](apps/desktop/) | Electron 主进程、Host、预加载、渲染与打包 |
| [`packages/runtime`](packages/runtime/) | Pi SDK、会话执行与工作区协调 |
| [`packages/ui`](packages/ui/) | React 组件、hooks 与 Zustand 状态 |
| [`packages/services`](packages/services/) | 业务服务与持久化 |
| [`packages/shared`](packages/shared/)、[`packages/rpc`](packages/rpc/)、[`packages/client`](packages/client/) | 桌面协议、RPC 框架和客户端 SDK |
| [`packages/provider`](packages/provider/)、[`packages/provider-node`](packages/provider-node/) | 模型服务商配置与 Node 适配 |
| [`packages/server`](packages/server/)、[`packages/ling-server-cli`](packages/ling-server-cli/) | 服务端与独立启动工具 |
| [`packages/plugin-api`](packages/plugin-api/)、[`plugins`](plugins/) | 桌面插件 SDK、插件与共用资源 |
| [`scripts`](scripts/)、[`docs`](docs/) | 工程脚本、文档和第三方声明 |
| [`apps/mobile`](apps/mobile/)、[`plugins/mobile-link`](plugins/mobile-link/)、[`packages/protocol`](packages/protocol/) | 预留的 RN 客户端、桌面连接插件和跨端协议 |
| [`extensions`](extensions/)、[`skills`](skills/) | 预留的自研 Pi 扩展和技能 |

- `apps/mobile`、`plugins/mobile-link`、`extensions/`、`skills/` 当前仅作目录预留。

## 项目声明

功能与优惠范围、维护规则、执行与数据风险，以及许可和第三方版权说明，详见 [NOTICE.md](NOTICE.md)。
