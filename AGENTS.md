# LING 开发规范

本项目以 DSH 为基础，优先维护个人使用的 Electron 桌面端。以当前源码和[工作区命令](package.json)为准。

## 工作方式

- 本地与远端只用 `master`。仅按用户要求提交、推送或发布。安装依赖不改 Git 配置。
- 先追踪调用方、配置和测试。定位问题时区分已确认原因与假设，结合日志和运行证据。未要求修复时先汇报调查结果。
- 仅在重大架构调整或复杂功能变更时，按需在 [specs/](specs/) 记录设计决策、状态归属、接口和验收场景。日常修改无需先写规格。
- 交互变化先维护 E2E，工程脚本和运行时改动先补相关回归测试。
- 优先复用现有实现。移除功能时同步清理调用方、依赖、配置、文档和开发技能。未经要求不增加兼容层，不恢复已移除的模块，不覆盖无关改动。
- `backup/` 是旧版 LING 参考代码。默认搜索和检查跳过它，只有明确需要参考时才读。保留用户工作区、会话、配置、登录状态和未提交文件。

<a id="commands"></a>
## 日常命令

从仓库根目录运行。Node 和 pnpm 版本见 [package.json](package.json)。完整工作流见[开发说明](docs/development.md)。

| 场景 | 命令 |
| --- | --- |
| 安装依赖 | `pnpm install --frozen-lockfile` |
| 编译并启动桌面 | `pnpm dev:desktop` |
| 直接启动已有桌面产物 | `pnpm start:desktop` |
| Web 界面开发 | `pnpm dev:web`，已有产物时可加 `--skip-build` |
| 完整构建 | `pnpm build` |

Web 监听器和全量构建会写入相同的产物目录。运行 `pnpm build`、`pnpm build:artifacts` 或 `pnpm dev:desktop` 前先停止监听。

<a id="conventions"></a>
## 架构与实现

- 改动 `packages/` 前阅读[架构](docs/architecture.md)、[包分组](packages/README.md)及对应目录规则。按[核心规范](docs/core-guidelines/README.md)维护插件，涉及跨进程、异步或状态管理时核对[防错规则](docs/defensive-patterns/README.md)。
- Electron 主进程负责窗口、原生能力和进程管理。桌面与浏览器共用 Web 界面。更换 UI 时优先修改对应的客户端插件，保留 Host、会话和模型接入协议。应用由 `dsh` profile 启动。
- 模块使用严格类型的 ESM。跨包使用公开入口，包内相对导入带 `.ts` 等实际扩展名。工作区依赖用 `workspace:*`，vendor 和 native 用 `workspace:~`。分开 Host 与 Client 的编译配置，源码测试避免混用构建产物。
- 用 Cordis 已有扩展点实现功能。注册通过 `ctx.effect()` 或 `ctx.on()` 管理生命周期，资源随插件释放，瀑布监听器按需调用 `next()`。修改 Agent Loop 时同步架构文档及相关消费者。
- 每项状态明确唯一所有者，跨进程、异步同步写清事件顺序、取消和幂等行为。不要用超时掩盖同步问题。跨边界标识使用品牌类型，文件、模型、配置、进程和网络输入须校验。错误处置见[错误规范](.agents/skills/dsh-error-handling/SKILL.md)。
- 模型可见的输入应从会话日志重建。遵守[会话格式](docs/session-format-status.md)和[会话投影](.agents/skills/dsh-session-projection/SKILL.md)约定，保留已发布的会话记录和迁移用例。用户需要采取迁移操作时补[升级说明](.agents/skills/dsh-create-upgrade-guide/SKILL.md)。
- 界面按 [LING 界面规范](.agents/skills/dsh-client-ui-ux/SKILL.md)开发。产品文案通过本地化字典或组件参数提供，保持中英文、键盘、主题及平台适配。界面改动在实际应用中验证。
- 不在日志、测试数据、截图或提交中暴露凭据、真实用户数据及内部地址。涉及上传、共享或公开发布时检查[隐私和内容](.agents/skills/dsh-public-content-check/SKILL.md)。

<a id="run-relevant-checks-locally"></a>
## 验证与交付

- 代码改动运行 `pnpm typecheck`、`pnpm lint` 和 `git diff --check`。检查相关告警，报告失败和未验证项。提交和推送无需重复已通过且输入未变的检查。
- 按[测试说明](docs/testing.md)选取受影响用例。会话变化保留 [snapshots](snapshots/AGENTS.md) 的回放覆盖。交付构建产物前运行 `pnpm build` 或在最近一次 `build:artifacts` 后运行 `pnpm build:check`。
- 文档按[文档说明](docs/AGENTS.md)维护，用 `pnpm doc-sync` 检查链接与路径。涉及第三方源码按 [vendor 说明](vendor/README.md)处理并保留许可信息。
