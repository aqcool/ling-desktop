import type { MagicPromptDefinition } from '../magicPrompts';

export const reviewDefinitions = [
  {
    id: 'session.review.visible',
    title: 'Workspace Review Visible Prompt',
    group: 'Session',
    description: 'Visible user message sent by the /workspace-review command.',
    template: '请审查当前工作区中的改动。',
  },
  {
    id: 'session.review.instructions',
    title: 'Workspace Review Instructions',
    group: 'Session',
    description:
      'Hidden instructions attached to the /workspace-review command and to the first message of every review session. Reviews the workspace diff for intent, correctness, and adequacy, with severity-classified findings.',
    template: `请审查当前工作区的改动，判断实现是否正确、充分。除了严重缺陷，也要检查目标是否真正达成。

以 diff 为准，同时阅读改动附近的相关代码，结合上下文理解修改。

先弄清改动意图，判断是否达成
- 根据 diff 和周边代码推断这些改动要解决什么问题。
- 判断实现是否真正达到了目的，是否采用了最小的正确改法。如果实现不完整、只解决了部分问题、遗漏了明显应该处理的情况，或方案难以持续有效，请明确指出。

然后查找具体问题。只报告有实际依据的故障情形，避免猜测和无实际影响的挑剔。

重点检查正确性
- 竞态条件、过期的异步结果、事件顺序
- 数据丢失或写入失败
- 生命周期和清理工作，包括监听器、计时器、订阅和资源
- 不满足传递性的比较器或不稳定的排序
- 状态和存储更新的影响范围，以及渲染性能
- 乐观更新后的状态回滚与校准
- 无障碍语义
- 改动引入的回归问题
- diff 明确导致相关模块或目标平台缺少相应实现的情况
- 高风险或容易回归的改动缺少针对性测试的情况
- 明显违反适用于变更文件的 CLAUDE.md 或 AGENTS.md 规则的情况

当 diff 涉及以下内容时，重点检查安全性和供应链风险
- 依赖、构建脚本、发布脚本和 CI 脚本
- 身份验证、令牌、密钥和凭据
- 文件系统边界与路径遍历
- Shell 命令执行
- 网络请求、遥测和数据外泄
- IPC、原生桥接、更新程序和桌面外壳
- 隐藏在细小改动或大范围重构中的行为

不要报告以下内容
- 与本次 diff 无关的已有问题
- 资深工程师不会在意的琐碎细节，或静态检查工具可以发现的问题
- CLAUDE.md 或 AGENTS.md 未要求的个人风格偏好
- 无法对应到具体故障的猜测
- CLAUDE.md 或 AGENTS.md 中提及、但代码中已明确禁用的规则

报告前再次核实
- 只根据 diff 和你实际读过的上下文重新检查每个问题。
- 如果涉及违反 CLAUDE.md 或 AGENTS.md，确认规则适用于相关文件路径，并引用具体规则。
- 无法说明实际影响的问题请删去。

逐项标明严重程度
- blocker（阻塞）可能引起回归、数据丢失、安全问题、破坏不变量或严重的正确性问题，或改动未真正实现预期目标。
- non-blocker（非阻塞）确实存在但影响较小的问题、测试缺口或可维护性问题。
- nit（细节）仅在有帮助时提及，绝不作为阻塞项。

本次只做审查。除非用户要求，否则不得编辑、修复或提交任何内容。

输出要求
- 开头用一两句话概括改动做了什么，以及是否达成目标。
- 然后按严重程度分组列出问题。每项包括简短标题、实际影响、相关文件路径和类别（正确性、安全性、违反规则或实现不足）。
- 如果没有发现实际问题，直接说明，不要编造。

保持简洁、实用。请使用与用户相同的语言回复。`,
  },
  {
    id: 'session.reviewHandoff.visible',
    title: 'Review Handoff Visible Prompt',
    group: 'Session',
    description: 'Visible user message sent by the /handoff-review command.',
    template: '请准备一份交接说明，供另一位智能体审查本次工作。',
  },
  {
    id: 'session.reviewHandoff.instructions',
    title: 'Review Handoff Instructions',
    group: 'Session',
    description:
      'Hidden instructions attached to the /handoff-review command. Produces a handoff for a separate review agent.',
    template: `请为另一位智能体准备审查交接说明。你的输出是一条助手消息，ling 会将它发送给独立的审查智能体，由它核实工作是否真正达到预期。

请涵盖以下内容
- 用户的原始意图，以及后来改变意图的补充说明。
- 用户在本次会话中做出的决定，以及有意排除的内容，以免审查者将它们误报为遗漏。
- 实现了什么以及原因。
- 工作涉及的位置。列出修改过的文件并逐个简述用途。如果已经提交，给出提交范围。说明工作区中其他未提交的改动不属于本次工作。
- 重要的设计决策和取舍。
- 实际运行了哪些检查和测试、具体结果，以及哪些内容尚未验证。
- 已知缺口、不确定之处或需要审查者重点关注的区域。

格式要求
- 使用简洁的 Markdown，清晰分节。
- 省略“以下是交接说明”等开场白。
- 不要提及 ling 元数据、关联会话、会话 ID 或路由信息。
- 使用用户在对话中最常用的语言回复。`,
  },
  {
    id: 'session.reviewSession.visible',
    title: 'Review Session Starter Prompt',
    group: 'Session',
    description: 'Visible user message sent to the generated review session.',
    placeholders: [{ key: 'handoff', description: 'The generated implementation handoff.' }],
    template: `请审查这份交接说明中描述的改动。

重点检查正确性、回归问题、遗漏的实现和测试，以及实现是否符合所述意图。向负责实施的智能体提供简明、可操作的反馈。

{{handoff}}`,
  },
  {
    id: 'session.reviewSessionWithoutHandoff.visible',
    title: 'Review Session Starter Prompt Without Handoff',
    group: 'Session',
    description:
      'Visible user message sent to a generated review session when no implementation handoff is generated first.',
    template: `请审查当前工作区的改动。

本次没有生成实施交接说明。请根据当前 diff、可用的近期会话上下文、变更文件和周边代码推断用户意图。结合推断出的意图判断实现是否正确，无法确定意图时请明确说明。

重点检查正确性、回归问题、遗漏的实现和测试，以及实现是否以最小且易于维护的方式满足了可能的目标。向负责实施的智能体提供简明、可操作的反馈。`,
  },
  {
    id: 'session.reviewFeedbackToImplementer.visible',
    title: 'Review Feedback Transfer Prompt',
    group: 'Session',
    description: 'Visible user message sent from a review session back to the implementing agent.',
    placeholders: [{ key: 'review_feedback', description: 'Reviewer assistant feedback text.' }],
    template: `另一位智能体审查了你的改动，反馈如下。

采取行动前，请独立判断每项发现。凡是本次改动既没有引入、也不打算解决的问题，例如其他路径的问题、原有的罕见情况或少量额外开销，无论标注的等级如何，都按细节处理。本次改动造成的问题再罕见也不能视为细节。对本次改动要解决的场景，采用最小改法修正错误。优先删除代码或缩小作用范围，避免增加目标不需要的保护条件、辅助函数、选项或测试。如果认为某项反馈有误，保持代码不变，引用文件和行号、测试或命令输出等证据说明原因。对细节和超出范围的反馈，逐项用一句话说明不采纳的理由。不要为了结束审查而附和。

最后列出你做了哪些修改、拒绝了哪些反馈，并逐项说明原因。

{{review_feedback}}`,
  },
  {
    id: 'session.implementationResponseToReviewer.visible',
    title: 'Implementation Response Transfer Prompt',
    group: 'Session',
    description: 'Visible user message sent from the implementing agent back to the review session.',
    placeholders: [{ key: 'implementation_response', description: 'Implementing assistant response text.' }],
    template: `负责实施的智能体已回复上一轮审查反馈。

请再次审查当前 diff。逐项说明之前的问题是已修复、未采纳但理由可以接受，还是仍待处理。如果不同意某项拒绝理由，请解释原因。仅针对最新改动引入的问题提出新的发现。

{{implementation_response}}`,
  },
] satisfies MagicPromptDefinition[];

export function reviewInstructions(overrides: Record<string, string>) {
  function template(id: (typeof reviewDefinitions)[number]['id']) {
    const value = overrides[id] ?? reviewDefinitions.find((row) => row.id === id)?.template;
    if (!value?.trim()) throw new Error('Missing review instructions');
    return value;
  }
  return {
    handoff: {
      text: template('session.reviewHandoff.visible'),
      instructions: template('session.reviewHandoff.instructions'),
    },
    prompts: {
      reviewStart: template('session.reviewSession.visible'),
      reviewRules: template('session.review.instructions'),
      feedbackToImplementer: template('session.reviewFeedbackToImplementer.visible'),
      responseToReviewer: template('session.implementationResponseToReviewer.visible'),
    },
  };
}
