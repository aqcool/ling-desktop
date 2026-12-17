# Deep Link 与项目配置信任边界

> 状态：Implemented（2026-08-06）
>
> 关联规格见 [Pi 命令与钩子](../plugins/pi-commands-hooks.md)。

## 背景

Ling Desktop 支持 `ling://workspace/open?path=...` 打开本地工作区，也会在项目发现范围内读取
`.pi/prompts/`、`.pi/desktop-hooks.json` 和 `.pi/agents/*.md`。
外部 deep link、repository 文件和远端 workspace 都不属于用户级可信配置：确认“打开目录”不等于确认
“执行目录中的代码”。

## 安全边界

- Windows `ling://` 协议命令必须将外部 URL 放在 `--` 之后：生产态为
  `"<Ling.exe>" "--" "%1"`，开发态为 `"<electron.exe>" "<entry>" "--" "%1"`。
  `registerDeepLinkProtocol` 是注册 owner；每次正常启动都覆盖旧注册，避免保留不安全模板。
- Windows 打包产物在签名前关闭 `enableNodeCliInspectArguments`，使旧注册尚未更新时的
  `--inspect` / `--inspect-brk` 也不能启动主进程调试器。该设置不修改未打包的开发 Electron，
  也不关闭 Agent 启动所需的 `runAsNode`。
- 参数隔离必须发生在 Electron 原生启动解析之前。应用 JavaScript 中的 URL 校验和单实例锁
  不能替代这一边界；OAuth、支付、workspace、share 回调仍保留原有路由与校验。
- `ling://workspace/open` 是外部输入，不能等价于用户在应用内选择目录。
- deep link 传入的 workspace path 必须在任何 filesystem probe 前拒绝 UNC / 网络路径。
- deep link 打开本地目录前必须有用户确认；用户取消时不得缓存或投递 workspace path。
- 确认 deep link 仅授权打开路径。Pi 的项目信任状态保持不变。
- 项目配置中的扩展字段包括 `plugins.enabledPlugins`、`plugins.dirs`（仅作待信任候选）、
  `skill` 以及设置页的 `skills[绝对路径]` 开关。自动发现的 `ling.json`、
  `.ling/config.json` 和显式 `projectConfigPath` 使用同一白名单。
- 项目配置中的 `network`（含代理、CA、No Proxy、超时）、`storage`（含根目录和 session DB）、
  `permission`、`features`、`memory`、`modelStream`、`logging`、`ui`、`toolConcurrency`、
  `modelAnomalyGuard`、`skills` 的运行参数，以及插件全局开关、市场和卸载记录均不生效；`plugins.dirs` 不进入可执行配置。
  这些字段在 schema 校验前排除，非法值也不能使同文件的合法扩展声明失效。新增字段默认不向项目开放。
- 项目文件中的 `plugins.options` 全部剥离。插件的 `userConfig` 可进入 MCP 的命令、参数、环境变量和 URL，
  不能因插件已安装就信任仓库提供的值；包括解释器探测在内的插件启动行为可能早于工具调用审批。
  设置页或 CLI 显式保存的项目选项仍可覆盖用户默认，但只写入 Host 用户私有的
  `plugin-secrets.json`，按 workspace root 隔离，复用既有锁与原子写入。普通选项同样适用。
  旧项目文件中的值不自动迁移、不回退读取；用户须在设置页重新保存。清除项目值后回退到可信外层或用户值。
- 用户配置、设置页注入的环境变量和可信启动参数继续控制运行参数；自定义证书仍允许用户指定任意路径。
  用户存储和插件 inventory 根目录不得由项目文件重定向，包括独立的 workspace storage 查询入口。
- 桌面运行时通过 Pi 的 ProjectTrustStore 检查工作目录。仅已信任项目可加载项目模板和项目钩子。只读模式不运行桌面钩子。旧项目 JSON 中的命令和钩子声明不再参与执行。
- 用户角色来自 Pi 用户目录的 `agents/`，仅信任项目可加载 `.pi/agents/`。子会话继承父会话权限，角色的工具列表只能缩小范围，`plan` 仅允许读取。

## Rollout 与回滚

```text
工作目录 → Pi 项目信任检查 → 项目模板与桌面钩子扩展
设置页或 CLI 显式保存项目选项 → Host 用户私有存储 → 按 workspace root 叠加 → 插件 MCP
用户配置 + 可信启动输入 → 网络、CA、存储与其他运行参数 → Agent adapter
```

```text
外部 URL → Windows 协议注册 owner 写入的 exe [entry] -- URL
         → Electron 将 -- 后的内容作为数据 → 既有 Deep Link 路由与确认
旧注册 → 新 Windows 产物的 Inspector fuse 拒绝调试参数 → 正常启动后重写安全注册
```

## 观测与隐私

钩子执行失败时只报告事件和失败状态，避免记录命令原文、参数与事件内容。

## 验证要点

- 两种自动发现文件、子目录覆盖和显式项目配置均不能覆盖用户网络、证书、存储、权限或其它运行参数。
- 无用户网络配置时，项目代理不能收到请求，项目 CA 不被读取；同一 CA 通过用户配置显式设置后仍可使用。
- 含非法运行参数或插件选项的项目文件不能修改 Pi 模板、钩子或项目信任状态。
- 仓库插件选项不能覆盖解释器路径、环境变量、URL 或用户密钥；启动读取不得迁移这些值。
  显式保存普通项目选项后运行时可用，仓库配置不含该值；重新加载、清除、嵌套项目及不同项目仍保持隔离。
- 旧项目 JSON 中的钩子不会触发执行。
- 项目 `plugins.dirs` 只产生待信任候选：未在用户域记录里命中「Trust identity + 插件根 + 声明摘要」的
  目录插件强制停用，不解析 MCP、技能、Agent；仓库里的同名记录文件不会被读取。
  规则见 [项目目录插件的手动信任](../plugins/workspace-plugin-dir-trust.md)。

- Windows 生产态和开发态注册均将 `--` 放在 URL 前，重复注册仍保持安全模板；macOS/Linux
  注册行为保持不变，注册失败仍记录原有警告。
- 加入 `--` 后，OAuth、支付、workspace、share URL 在冷启动参数解析及单实例投递中保持不变。
- 真实 Electron 启动时，`--` 后的 `--inspect`、`--inspect-brk`、`--remote-debugging-port`
  不得开启调试器；Windows 发布包还须核验 Inspector fuse 已关闭，覆盖旧注册升级场景。
- Windows 发布验收覆盖新安装、旧注册升级、冷启动和已有实例，以及浏览器实际打开协议的路径。
- UNC deep link 不调用 filesystem stat，也不投递 `OpenWorkspacePath`。
- 用户取消 deep link 确认时，不打开目录。
- 用户确认打开本地目录后，Pi 仍跳过未信任项目的命令和钩子。信任状态改变后，下一轮重新读取项目资源。
