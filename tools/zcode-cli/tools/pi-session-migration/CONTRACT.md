# ZCode 旧会话导入 Pi

`/import-zcode-session <session-id>` 从旧 CLI 数据库读取指定会话，并导入当前 Pi 工作区。工作区需匹配会话绑定目录。导入完成后，插件请求 Pi 打开目标会话。若打开被取消，文件仍可在 Pi 的历史中打开。

从工作区目录运行 `pnpm --dir <ZCode checkout> --filter @zcode/pi-session-migration pi` 试用 Pi 原生运行时及迁移插件。首次运行前从仓库根目录执行 `pnpm --filter @zcode/workspace-runtime... build`。默认数据库为 `~/.zcode/cli/db/db.sqlite`。使用自定义数据库时，在命令的会话 ID 后附上数据库绝对路径。

同一会话 ID 在当前目标目录中最多导入一次。来源只读，导入保留活动分支的用户与助手历史及时间。旧工具结果和附件名随文本迁移。Pi 从用户下一次提交开始执行新轮次。完整规则见 [Pi SDK 核心迁移](../../docs/design/v2/loop/pi-sdk-migration.md)。
