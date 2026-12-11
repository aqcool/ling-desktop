# 桌面 Pi 运行时

[桌面进程入口](workspace/src/desktop.ts) 由 [构建脚本](../../scripts/build-desktop-pi.mjs) 打包。它使用本目录下的 `@ling/pi-runtime`，本地会话无需启动独立 CLI。

| 位置                                                                  | 职责                                      |
| --------------------------------------------------------------------- | ----------------------------------------- |
| [src](src/)                                                           | Pi SDK 集成、模型请求、工具和扩展生命周期 |
| [workspace](workspace/)                                               | 工作区初始化、命令准入和桌面消息投影      |
| [session](session/)                                                   | 会话协调、分支与上下文处理                |
| [adapters](adapters/)                                                 | 存储、配置及外部接口适配                  |
| [contracts](contracts/)、[shared-types](shared-types/)、[i18n](i18n/) | 内部契约、共享类型与语言资源              |
| [dependencies](dependencies/)                                         | 随构建分发的原生搜索工具归档              |

桌面 UI 插件和自研 Pi 扩展分别由 [plugins](../../plugins/) 和 [extensions](../../extensions/) 维护。
