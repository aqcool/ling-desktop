# Built-in Provider 配置双环境打包

模板与模型的日常维护见[维护入口](./builtin-provider-maintenance/README.md)；本文继续维护构建与环境转换合同。

## 所有权与边界

构建工具单独拥有配置选择职责，读取现有 `ZCODE_ENV=test|production`。
显式环境变量优先；未设置时读取可选的本机环境文件，再默认 test。
`NODE_ENV` 只影响读取哪组环境文件。非法非空 `ZCODE_ENV` 会阻止构建。

| 产品环境   | 仓库源文件                                                 |
| ---------- | ---------------------------------------------------------- |
| production | `packages/provider-node/resources/zcode-builtin.json`      |
| test       | `packages/provider-node/resources/zcode-builtin.test.json` |

两份配置由 `packages/provider-node` 维护，都是完整 Release。发布或修改模型配置时分别校验两份文件。构建只选择并读取其中一份，不改写源文件。

签名准入另外在现有 Adapter 增加 `api.z.ai`、`zcode.z.ai` 精确 hostname，
`bigmodel.cn` 已由既有 `*.bigmodel.cn` 覆盖。不扩大到整个 `*.z.ai`，
也不改变公共 Family 分类工具的其他消费者。与产品环境开关无关，仅依实际 URL 判断。
账号 Start／Off-Peak 的不签名例外优先于域名；个人／团队及显式套餐 Key 继续走原入口。

```text
ZCODE_ENV + 对应完整 JSON
             |
             v
共同构建入口：选文件、完整 Release 解码校验
             |
       +-----+--------------------+
       |                          |
       v                          v
Desktop / CLI / SEA 资源     HTTP / Remote / Server CLI 嵌入常量
       |                          |
       +------------+-------------+
                    v
          原有 Built-in Source / Registry
```

Desktop 资源仍为 `resources/config/provider/zcode-builtin.json`；CLI 为
`dist/provider/zcode-builtin.json`；SEA key 仍为 `zcode-provider/zcode-builtin.json`。
Server 保持原有 JSON 编译常量。开发态 Desktop 根据同一个编译环境定位仓库源文件。
显式配置路径注入优先级不变。

读取／解析失败直接终止构建，禁止跨环境 fallback。复用现有 Release 解码器，
不维护第二份 Schema。构建工具只做本地文件读取，不联网下载配置。

跨平台加载 Release 解码器时，必须将文件系统路径转换为 `file:` URL 后交给
`tsImport`，避免 Windows 盘符被 ESM loader 识别为协议。两种环境共用这一入口，
不改变配置选择、校验和禁止跨环境 fallback 的策略。

## 缓存与时序

- 普通 CLI、Desktop、Server 构建仍按原流程执行，不新增缓存层。
- bootstrap 每次重新构建 Agent JS，并由同次 CLI 构建验证和刷新旁边的配置资源，避免 Source Server archive 带入旧 Agent。
- Turbo 的 CLI build 与 build:desktop-agent 包含 ZCODE_ENV、相关 .env、两份配置及公共构建工具。
- Desktop E2E 构建指纹包含公共工具与配置输入；已有环境指纹继续复用。
- 远程 Server 已将配置嵌入 JS；现有 source hash / artifact hash 自然使配置变化触发重新打包。
- 不通过覆写仓库源文件选择环境；不同环境并行构建须使用各自 worktree／输出目录，
  不新增对同一个 dist 的并发写入保证。

线上配置发布、revision/LKG 选择和 endpoint 隔离不变：本次只决定包内初始配置。
桌面 continuous 和手机 shared-host/replayable 链路无状态、协议或执行权变更。

## 验证

用内容不同的源文件路径区分环境，覆盖缺失／坏 JSON／坏 Schema、环境优先级、
已有 JS 时重新构建并刷新配置、同环境内容更新、SEA 资源及最终嵌入产物。真实两份配置分别解码。
不以“当前两份相同所以测试通过”代替环境选择断言，不要求真实模型请求。
