# Pi 原生扩展

这里预留给 Ling 自研的 Pi 扩展。各扩展独立维护，未来通过 Pi SDK 原生扩展接口和资源加载器接入，遵循 Pi 的信任设置。目录里的 README 不会触发加载。

- [memory](memory/) 管理可跨会话复用的记忆。
- [subagent](subagent/) 处理子任务委派和结果汇总。
- [planning](planning/) 处理计划的生成与跟踪。

桌面界面和设备连接能力放在 [plugins](../plugins/)，可复用的任务指南放在 [skills](../skills/)。
