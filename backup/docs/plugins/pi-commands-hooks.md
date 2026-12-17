# Pi 命令与钩子

## 配置与执行

- 桌面「命令」管理 Pi 的用户和项目 Markdown 模板。用户根目录取 Pi 的 getAgentDir()，项目根目录取工作目录下的 .pi。prompts 下的单层 name.md 由 Pi 展开参数，停用时保留为 name.md.disabled。保留 description、argument-hint 和未编辑的元数据。扩展注册的命令由原扩展管理，桌面不改写扩展源码。
- 「钩子」管理桌面内置 Pi 扩展的 desktop-hooks.json。它是扩展自己的配置。用户和项目各有一份，hooks 数组按顺序保存事件、可选匹配器、执行方式、命令、参数、超时与启用状态。Pi 的 session_start、input、before_agent_start、tool_call、tool_result、tool_execution_end、agent_end、session_shutdown 直接触发 pi.on 回调。匹配工具名或输入文本，空值全匹配。进程和 shell 都通过 pi.exec 运行，进程参数 $EVENT 可传入事件与自定义字段的 JSON。同步 tool_call 非零退出阻止调用。异步任务随会话退出取消。
- 仅 Pi 已信任的项目加载项目命令和钩子。只读模式不执行钩子。不从旧配置导入或执行命令和钩子。目录与配置损坏时不覆盖，用户数据同步只使用同一用户目录。远程操作经目标 Host，保持 workspaceIdentity 隔离。

```text
设置页 → 目标 Host → 校验后写入 Pi 资源目录
下一轮输入 → 运行时核对项目可信状态和资源内容 → 有变化则释放旧会话并重新加载
原始 /输入 → Pi 扩展命令或模板 → Pi 事件 → 桌面扩展回调 → pi.exec
```

## 验收

1. 隔离目录用桌面设置页新增、编辑、启停、删除用户模板及钩子，验证文件和重载后状态。旧配置不变。
2. 用真实 Pi 会话验证参数展开、修改后下轮刷新、禁用、未信任项目隔离和信任变更。旧目录的命令不能进入斜杠菜单。
3. 验证工具调用前拦截、只读不运行钩子、无效配置不会被覆盖。
