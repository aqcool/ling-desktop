---
description: "在会话面板中显示最新一轮的实时进度、耗时和工具调用历史。"
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-task-monitor

[English](README.md) | 中文

## 概述

[会话面板](../ui-session-panel/README.zh.md)显示最新一轮的执行阶段和耗时。工具调用默认显示最近四次，展开可查看全部。点击记录可定位到对话里的调用。进度球跟随外观设置和系统的减弱动态效果偏好。

## 使用本包

[Web 组合配置](../../bundle/web-app/cordis.patch.yml)在桌面端和 Web 端加载此插件。插件向 `conversation.session.panel.section` 注册 `task-progress` 分栏，读取对话中按轮次整理的工具调用、助手输出、重试、上下文压缩记录，以及会话中待用户处理的请求。结束事件决定最终状态和耗时。

## 模型体验

无。插件只读取客户端已有状态。

#### KV 缓存影响

无。插件不会改变发给模型的请求。

## 已知限制与延期工作

历史只覆盖最新一轮已经加载的部分。嵌套调用尚未渲染时，点击记录会定位到父工具。调用缺少起止时间时显示状态。

## 开发说明

粒子渲染器保留了[原始 MIT 许可](src/client/AGY-LICENSE.txt)。[面板测试](../../../apps/web/tests/session-panel-layout.e2e.ts)覆盖历史回放和实时更新。
