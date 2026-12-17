# 构建与资源清理验收

- 桌面开发由 pre-dev 准备一次 Pi。模型目录由 Pi SDK 提供，桌面、运行时与服务端构建无需额外的模型文件。
- Server 开发直接启动 tsup。HTTP 和远程构建保留第三方声明，CLI 打包保留 Node 许可和来源。声明从已安装的生产依赖生成。可选搜索工具由现有目标目录提供，Windows 发行仍须有 Job host，缺失时不能生成可发布包。
- UI 只移除没有消费者的组件、翻译和重复图片。远端资源缺失时提示运行 `pnpm prepare:remote-assets`。保留套餐连接提示、模型选择、README 图片和各平台图标。草稿复用现有 workspace key，远程会话隔离和草稿状态所有者不变。
- 工程验收覆盖两种环境下的 Agent 配置与 Builder 来源、Server 配置加载和发行声明。运行脚本回归、工程测试、桌面资源准备、Server 构建和本机启动检查。核对中英文 key、运行 typecheck、lint 和基础组件 Hooks 专项扫描。

```text
开发入口 → pre-dev → Pi 与模型配置 → 桌面监听
打包入口 → 已校验的配置路径 → Electron Builder
生产依赖 → 第三方声明 → HTTP / 远程 Server / CLI 发行目录
```
