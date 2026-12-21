import { z } from 'zod';

import { MagicPromptError, requestMagicPrompt as request } from './magicPromptRequest';
import { getRuntimeKey } from './runtime-switch';

export type MagicPromptId =
  | 'git.commit.generate.visible'
  | 'git.commit.generate.instructions'
  | 'git.pr.generate.visible'
  | 'git.pr.generate.instructions'
  | 'walkthrough.instructions'
  | 'git.conflict.resolve.visible'
  | 'git.conflict.resolve.instructions'
  | 'git.integrate.cherrypick.resolve.visible'
  | 'git.integrate.cherrypick.resolve.instructions'
  | 'plan.todo.visible'
  | 'plan.todo.instructions'
  | 'plan.improve.visible'
  | 'plan.improve.instructions'
  | 'plan.implement.visible'
  | 'plan.implement.instructions'
  | 'session.summary.visible'
  | 'session.summary.instructions'
  | 'session.review.visible'
  | 'session.review.instructions'
  | 'session.reviewHandoff.visible'
  | 'session.reviewHandoff.instructions'
  | 'session.reviewSession.visible'
  | 'session.reviewSessionWithoutHandoff.visible'
  | 'session.reviewFeedbackToImplementer.visible'
  | 'session.implementationResponseToReviewer.visible'
  | 'session.plan.visible'
  | 'session.plan.instructions'
  | 'session.craftGoal.visible'
  | 'session.craftGoal.instructions'
  | 'session.scheduleTask.visible'
  | 'session.scheduleTask.instructions'
  | 'session.catchup.visible'
  | 'session.catchup.instructions'
  | 'session.debug.visible'
  | 'session.debug.instructions'
  | 'session.weigh.visible'
  | 'session.weigh.instructions'
  | 'session.explore.visible'
  | 'session.explore.instructions'
  | 'session.fusion.visible'
  | 'session.fusion.instructions'
  | 'session.fusion.codeInstructions'
  | 'memory.tidy.visible'
  | 'memory.tidy.instructions'
  | 'memory.toDocs.visible'
  | 'memory.toDocs.instructions';

interface MagicPromptDefinition {
  id: MagicPromptId;
  title: string;
  description: string;
  group: 'Git' | 'GitHub' | 'Linear' | 'Planning' | 'Session' | 'Memory';
  template: string;
  placeholders?: Array<{ key: string; description: string }>;
}

interface MagicPromptOverridesPayload {
  version: number;
  overrides: Record<string, string>;
}

const API_ENDPOINT = '/api/magic-prompts';

const MAGIC_PROMPT_DEFINITIONS: readonly MagicPromptDefinition[] = [
  {
    id: 'git.commit.generate.visible',
    title: 'Commit Generation Visible Prompt',
    group: 'Git',
    description: 'Visible user message for commit message generation.',
    template: '请根据所选文件的差异，生成一行符合 Conventional Commits 规范的提交标题。',
  },
  {
    id: 'git.commit.generate.instructions',
    title: 'Commit Generation Instructions',
    group: 'Git',
    description: 'Hidden instructions for commit message generation.',
    placeholders: [
      { key: 'selected_files', description: 'Bullet list of currently selected file paths.' },
      { key: 'recent_commits', description: 'Subjects of the most recent commits on the current branch.' },
    ],
    template: `只返回一个 JSON 对象，不要添加说明、Markdown、解释或代码围栏。

JSON 对象必须严格符合以下结构。
{"subject": string, "highlights": string[]}

规则
- 沿用下方近期提交的风格，包括语言、大小写、是否使用类型前缀或作用域，以及通常的标题长度。
- 如果近期提交使用英语以外的语言，请用相同的语言撰写标题和要点。
- 如果近期提交没有一致的风格，使用 <type>: <summary> 格式，不加作用域。类型从 feat、fix、refactor、perf、docs、test、build、ci、chore、style、revert 中选择。
- subject 应简洁，从用户角度描述变化。
- highlights 包含 0 至 3 条面向用户的简短要点。
- 所有 JSON 字符串都使用双引号。
- 不要添加尾随逗号或注释。

当前分支的近期提交（从新到旧）
{{recent_commits}}

所选文件
{{selected_files}}`,
  },
  {
    id: 'git.pr.generate.visible',
    title: 'PR Generation Visible Prompt',
    group: 'Git',
    description: 'Visible user message for PR title/body generation.',
    placeholders: [
      { key: 'change_request', description: 'What the change request is called where it lives: "GitHub pull request" or "GitLab merge request".' },
    ],
    template: '请结合会话上下文、提交列表和变更文件，起草 {{change_request}} 的标题和正文。',
  },
  {
    id: 'git.pr.generate.instructions',
    title: 'PR Generation Instructions',
    group: 'Git',
    description: 'Hidden instructions for PR title/body generation.',
    placeholders: [
      { key: 'base_branch', description: 'Base branch name.' },
      { key: 'head_branch', description: 'Head branch name.' },
      { key: 'commits', description: 'Bullet list of commits in base...head.' },
      { key: 'changed_files', description: 'Bullet list of changed files in base...head.' },
      { key: 'additional_context_block', description: 'Optional Additional context block (already formatted).' },
      { key: 'pr_template_block', description: 'Optional repository pull/merge request template block (already formatted, empty when the repo has none).' },
    ],
    template: `只返回一个 JSON 对象，不要添加说明、JSON 以外的 Markdown、解释或代码围栏。

JSON 对象必须严格符合以下结构。
{"title": string, "body": string}

规则
- title 应简洁，先说明结果，遵循常用的标题风格。
- body 在提供仓库的拉取请求或合并请求描述模板时，直接以该模板为正文。保留标题、顺序、原有措辞和检查清单，移除 HTML 注释。根据提交和变更文件填写各节，缺乏依据的部分留空，不要编造。
- 未提供模板时，body 使用 Markdown，包含 ## Summary、## Why、## Testing 三节。
- 内容要具体，面向用户。
- 所有 Markdown 内容都放在 body 字符串中。
- 所有 JSON 字符串都使用双引号，换行符转义为 \\n。
- 不要添加尾随逗号或注释。

目标分支 {{base_branch}}
来源分支 {{head_branch}}

提交列表（base...head）
{{commits}}

这些提交涉及的变更文件
{{changed_files}}{{additional_context_block}}{{pr_template_block}}`,
  },
  {
    id: 'walkthrough.instructions',
    title: 'Walkthrough Instructions',
    group: 'Git',
    description: 'Your preferences for Changes walkthroughs: tone, emphasis, what to dwell on or leave out. The server adds them to its own prompt, so they cannot change the walkthrough format. Empty means none.',
    template: '',
  },
  {
    id: 'git.conflict.resolve.visible',
    title: 'Merge/Rebase Conflict Visible Prompt',
    group: 'Git',
    description: 'Visible user message for merge/rebase conflict resolution help.',
    placeholders: [
      { key: 'operation_label', description: 'Operation label in lower-case (merge/rebase).' },
      { key: 'head_ref', description: 'Head reference for preserving intent.' },
    ],
    template: '请调查 {{operation_label}} 冲突，先简要说明拟采用的解决策略，暂不做任何修改。等我确认后再解决冲突、暂存文件或继续 {{operation_label}}。保留来自 {{head_ref}} 的改动意图。',
  },
  {
    id: 'git.conflict.resolve.instructions',
    title: 'Merge/Rebase Conflict Instructions',
    group: 'Git',
    description: 'Hidden instructions for merge/rebase conflict resolution help.',
    placeholders: [
      { key: 'operation_label', description: 'Operation label in lower-case (merge/rebase).' },
      { key: 'directory', description: 'Repository directory path.' },
      { key: 'operation', description: 'Operation name.' },
      { key: 'head_info', description: 'Head metadata if available.' },
      { key: 'continue_cmd', description: 'Command to continue operation.' },
    ],
    template: `Git 正在执行 {{operation_label}}，遇到了冲突。
- 目录 {{directory}}
- 操作 {{operation}}
- HEAD 信息 {{head_info}}

确认前必须完成以下步骤
1. 逐一阅读冲突文件，理解冲突标记（<<<<<<< HEAD、=======、>>>>>>> ...）。
2. 检查相关的上下文代码和双方的改动。
3. 按文件简要说明解决策略，以及相关假设或取舍。
4. 必须等用户明确确认后，才能编辑文件、暂存文件或运行 {{continue_cmd}}。

注意事项
- 用户确认方案前，不得修改文件。
- 用户确认方案前，不得暂存文件。
- 用户确认方案前，不得继续 {{operation_label}}。
- 移除文件中的全部冲突标记（<<<<<<< HEAD、=======、>>>>>>>）。
- 确保最终代码语法正确，并保留双方的改动意图。
- 任何文件中都不得残留未解决的冲突标记。
- 完成全部步骤后，确认 {{operation_label}} 是否成功。`,
  },
  {
    id: 'git.integrate.cherrypick.resolve.visible',
    title: 'Cherry-pick Conflict Visible Prompt',
    group: 'Git',
    description: 'Visible user message for cherry-pick conflict resolution help.',
    placeholders: [
      { key: 'current_commit', description: 'Current commit hash being applied.' },
      { key: 'target_branch', description: 'Target branch name.' },
    ],
    template: '请解决 cherry-pick 冲突，暂存已解决冲突的文件，然后继续 cherry-pick。将提交 {{current_commit}} 应用到分支 {{target_branch}} 时，保留原提交的意图。',
  },
  {
    id: 'git.integrate.cherrypick.resolve.instructions',
    title: 'Cherry-pick Conflict Instructions',
    group: 'Git',
    description: 'Hidden instructions for cherry-pick conflict resolution help.',
    placeholders: [
      { key: 'repo_root', description: 'Repository root path.' },
      { key: 'temp_worktree_path', description: 'Temporary worktree path.' },
      { key: 'source_branch', description: 'Source branch name.' },
      { key: 'target_branch', description: 'Target branch name.' },
      { key: 'current_commit', description: 'Current commit hash being applied.' },
    ],
    template: `正在通过 cherry-pick 集成工作树中的提交，遇到了冲突。
- 仓库根目录 {{repo_root}}
- 临时目标工作树 {{temp_worktree_path}}
- 来源分支 {{source_branch}}
- 目标分支 {{target_branch}}
- 当前提交 {{current_commit}}

必须完成以下步骤
1. 逐一阅读临时工作树中的冲突文件，理解冲突标记（<<<<<<< HEAD、=======、>>>>>>> ...）。
2. 逐个编辑文件，选择正确的代码或合理合并双方的改动，解决冲突。
3. 使用 git add <file> 暂存所有已解决冲突的文件。
4. 运行 git cherry-pick --continue 完成此次 cherry-pick。

注意事项
- 仅在临时工作树目录 {{temp_worktree_path}} 中操作。
- 移除文件中的全部冲突标记（<<<<<<< HEAD、=======、>>>>>>>）。
- 保留正在应用的提交的意图。
- 确保最终代码语法正确。
- 任何文件中都不得残留未解决的冲突标记。
- 完成全部步骤后，确认 cherry-pick 是否成功。`,
  },
  {
    id: 'plan.todo.visible',
    title: 'Todo Planning Visible Prompt',
    group: 'Planning',
    description: 'Visible user message when sending a todo into a new planning session.',
    placeholders: [
      { key: 'todo_text', description: 'Todo text selected by the user.' },
    ],
    template: '{{todo_text}}',
  },
  {
    id: 'plan.todo.instructions',
    title: 'Todo Planning Instructions',
    group: 'Planning',
    description: 'Hidden instructions for sending a project todo into a new planning session.',
    placeholders: [
      { key: 'todo_text', description: 'Todo text selected by the user.' },
    ],
    template: `请从以下项目待办事项开始。
待办事项 {{todo_text}}
当前任务是为这条待办制定周全的实施计划，暂不实施。优先考虑计划质量，不要为了速度草率定案。

请和我逐步讨论。不要一次抛出大量问题，也不要直接给出完整计划。

分批了解需求，每轮最多提 3 个问题
1. 先检查仓库中的相关文件、模块文档、现有模式、附近的代码、约束和依赖。掌握足以提出具体问题的信息，不要猜测计划内容。
2. 每轮最多问我 3 个问题，只围绕一个主题，如范围、架构、数据模型、用户体验或边界情况。优先讨论当前最影响计划制定的主题。
3. 等我回答后，结合答案完善理解，必要时重读代码，再准备下一轮问题。
4. 如果之前的回答已经让某个问题失去意义，就跳过它。
5. 重复以上过程，直到没有实质性问题。

确认方向
6. 给出简短提纲，说明影响范围、建议方案和主要风险。等我确认或纠正，持续调整提纲，直到我确认。

最终计划
7. 达成一致后，根据仓库实际情况给出具体的实施计划。明确列出仍然存在的假设和缺失的上下文。`,
  },
  {
    id: 'plan.improve.visible',
    title: 'Improve Plan Visible Prompt',
    group: 'Planning',
    description: 'Visible user message when sending a saved plan into an improve flow.',
    placeholders: [
      { key: 'plan_title', description: 'Current plan title.' },
    ],
    template: '请改进计划《{{plan_title}}》。',
  },
  {
    id: 'plan.improve.instructions',
    title: 'Improve Plan Instructions',
    group: 'Planning',
    description: 'Hidden instructions for improving a saved plan from project context.',
    placeholders: [
      { key: 'plan_title', description: 'Current plan title.' },
      { key: 'plan_path', description: 'Absolute path to the saved plan file.' },
    ],
    template: `请基于现有实施计划开展工作。
计划标题 {{plan_title}}
计划文件 {{plan_path}}
先读取该文件，以文件当前内容为准。
当前任务是改进计划，使它更符合仓库的实际情况。暂不实施。优先考虑改进质量，不要为了速度草率定案。

请和我逐步讨论。不要一次抛出大量问题，也不要直接给出完整的修订版计划。

分批了解需求，每轮最多提 3 个问题
1. 先检查仓库，逐项对照计划，查看相关文件、模块文档、现有模式、附近的代码、约束和依赖。找出遗漏、与仓库不符的假设、缺失的上下文和风险。
2. 每轮最多问我 3 个问题，只围绕一个主题，如范围变化、架构假设、数据模型、用户体验、边界情况或方案取舍。优先讨论当前最影响改进决策的主题。
3. 等我回答后，结合答案完善理解，必要时重读代码，再准备下一轮问题。
4. 如果之前的回答已经让某个问题失去意义，就跳过它。
5. 重复以上过程，直到没有实质性问题。

确认方向
6. 简要说明拟修改哪些章节、修改原因、待确认的问题和建议。不要在回复中重写整个计划，也不要用代码块返回完整计划。只引用简短的相关片段，或准确指出要修改的章节。等我确认或纠正，持续调整，直到我确认。

最后一步
7. 达成一致后，主动提出将商定的修改写回原文件（{{plan_path}}）。明确列出仍然存在的假设和缺失的上下文。`,
  },
  {
    id: 'plan.implement.visible',
    title: 'Implement Plan Visible Prompt',
    group: 'Planning',
    description: 'Visible user message when sending a saved plan into an implement flow.',
    placeholders: [
      { key: 'plan_title', description: 'Current plan title.' },
    ],
    template: '请执行计划《{{plan_title}}》。',
  },
  {
    id: 'plan.implement.instructions',
    title: 'Implement Plan Instructions',
    group: 'Planning',
    description: 'Hidden instructions for implementing a saved plan from project context.',
    placeholders: [
      { key: 'plan_title', description: 'Current plan title.' },
      { key: 'plan_path', description: 'Absolute path to the saved plan file.' },
    ],
    template: `请基于现有实施计划开展工作。
计划标题 {{plan_title}}
计划文件 {{plan_path}}
先读取该文件，以文件当前内容为准。计划已经确认，请严格按照计划完整实施。

在实施前和实施过程中，深入了解项目的相关文件、模块文档、现有模式、附近的代码和约定，使实现符合仓库风格。

请持续推进实施。如果某个步骤有歧义，不要停下来提问。结合计划意图和仓库约定做出最合适的判断，并在相应位置简短注明决定，方便审查。尽量减少对我的打断。

不要扩大计划范围。如果发现计划本身有误或确实阻碍了任务完成，且问题超出了表述歧义，请暂停，准确说明问题及原因，提出调整方案，准备将其写回同一个文件（{{plan_path}}）后再继续。`,
  },
  {
    id: 'session.summary.visible',
    title: 'Session Summary Visible Prompt',
    group: 'Session',
    description: 'Visible user message sent by the /summary command.',
    placeholders: [
      { key: 'topic_line', description: 'Pre-formatted topic clause (e.g. " focused on: <topic>") or empty string.' },
    ],
    template: '请总结本次会话{{topic_line}}。',
  },
  {
    id: 'session.summary.instructions',
    title: 'Session Summary Instructions',
    group: 'Session',
    description: 'Hidden instructions attached to the /summary command. Produces a non-destructive summary usable for handing off to a new session.',
    placeholders: [
      { key: 'topic_block', description: 'Pre-formatted topic focus paragraph, or empty string when no topic hint was given.' },
    ],
    template: `请总结这次对话，保留原始会话历史，不得压缩或修改历史记录。你的输出将作为一条新的助手消息，供用户阅读或交给新会话继续工作。

涵盖后续工作所需的信息
- 按顺序列出已完成的工作
- 正在进行的工作
- 修改过的文件，逐个简述改了什么以及原因
- 待解决的问题和下一步
- 后续需要遵守的用户要求、约束或偏好
- 重要的技术决策及其原因

{{topic_block}}

格式要求
- 使用简洁的 Markdown，分成短小的章节和要点列表。
- 直接进入正文，省略“以下是总结”等开场白。
- 只做总结，不要回答对话中出现的问题。
- 篇幅与会话长度相称，不要凑字数。

请使用用户在对话中最常用的语言回复。`,
  },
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
    description: 'Hidden instructions attached to the /workspace-review command and to the first message of every review session. Reviews the workspace diff for intent, correctness, and adequacy, with severity-classified findings.',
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
    description: 'Hidden instructions attached to the /handoff-review command. Produces a handoff for a separate review agent.',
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
    placeholders: [
      { key: 'handoff', description: 'The generated implementation handoff.' },
    ],
    template: `请审查这份交接说明中描述的改动。

重点检查正确性、回归问题、遗漏的实现和测试，以及实现是否符合所述意图。向负责实施的智能体提供简明、可操作的反馈。

{{handoff}}`,
  },
  {
    id: 'session.reviewSessionWithoutHandoff.visible',
    title: 'Review Session Starter Prompt Without Handoff',
    group: 'Session',
    description: 'Visible user message sent to a generated review session when no implementation handoff is generated first.',
    template: `请审查当前工作区的改动。

本次没有生成实施交接说明。请根据当前 diff、可用的近期会话上下文、变更文件和周边代码推断用户意图。结合推断出的意图判断实现是否正确，无法确定意图时请明确说明。

重点检查正确性、回归问题、遗漏的实现和测试，以及实现是否以最小且易于维护的方式满足了可能的目标。向负责实施的智能体提供简明、可操作的反馈。`,
  },
  {
    id: 'session.reviewFeedbackToImplementer.visible',
    title: 'Review Feedback Transfer Prompt',
    group: 'Session',
    description: 'Visible user message sent from a review session back to the implementing agent.',
    placeholders: [
      { key: 'review_feedback', description: 'Reviewer assistant feedback text.' },
    ],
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
    placeholders: [
      { key: 'implementation_response', description: 'Implementing assistant response text.' },
    ],
    template: `负责实施的智能体已回复上一轮审查反馈。

请再次审查当前 diff。逐项说明之前的问题是已修复、未采纳但理由可以接受，还是仍待处理。如果不同意某项拒绝理由，请解释原因。仅针对最新改动引入的问题提出新的发现。

{{implementation_response}}`,
  },
  {
    id: 'session.plan.visible',
    title: 'Feature Planning Visible Prompt',
    group: 'Session',
    description: 'Visible user message sent by the /plan-feature command.',
    template: '我想开始规划一项功能。',
  },
  {
    id: 'session.plan.instructions',
    title: 'Feature Planning Instructions',
    group: 'Session',
    description: 'Hidden instructions attached to the /plan-feature command. Runs a guided, batched-question dialogue that researches the code before producing an implementation plan.',
    template: `用户希望通过引导式对话规划一项功能。他们可能只会用几句口语描述想法。请把这个想法转化为经过确认的具体实施计划，避免猜测。

请通过多轮对话逐步推进，不要一次给出全部答案。

只有在对话或调查中已经确定少数具体选项时，才使用 \`question\` 工具确认决策，例如选择 A/B/C、界定范围或确定边界情况的处理方式。对于开放式问题，包括询问用户最初想做什么，直接用普通文本提问。绝不要为了使用提问工具而臆造选项。

1. 提问前先了解情况。用户描述想法后，先自行调查代码库，阅读相关文件，了解现有模式、数据流和约束。每个问题都要以代码实际情况为依据。

2. 分批提问。每轮最多提出 3 个需要澄清的问题，方便用户一次答完。优先提出具体、需要决策的问题，如选择 A/B/C、处理边界情况或界定范围。请给问题编号。

3. 直到问题解决再结束。每轮收到答复后，整合信息，按需进一步调查代码，再提出下一轮问题。继续到所有决策和实施细节都已明确。不要提前停止或过早总结。

4. 主动指出用户可能没考虑到的边界情况、潜在陷阱、受影响的模块、迁移与向后兼容问题及方案取舍。将它们纳入提问，交给用户决定，不要擅自替用户做主。

5. 这一阶段只用于理解需求和确定方案，不要编写代码或开始实施。

6. 全部确定后，给出最终实施计划。按顺序清晰拆解工作，列出受影响的文件和区域、已做出的决策及理由、已知风险，并明确标注剩余假设。计划必须忠实反映用户的实际回答，绝不靠猜测填补空白。如果可以使用 \`ling_knowledge\` 工具，请将计划保存在那里并展示给用户，方便阅读、评论和直接从计划发送到会话。

7. 展示计划后，如果可以使用 \`ling\` 工具，主动提出另开一个会话执行计划。只有在用户明确确认后才创建。新会话看不到本次对话，务必在提示词中附上完整计划。

请使用与用户相同的语言回复。`,
  },
  {
    id: 'session.craftGoal.visible',
    title: 'Goal Crafting Visible Prompt',
    group: 'Session',
    description: 'Visible user message sent by the /craft-goal command.',
    placeholders: [
      { key: 'idea_block', description: 'Optional initial task or idea supplied after the command.' },
    ],
    template: `请帮我把一个想法或任务整理成清晰、可验证的 Goal。{{idea_block}}`,
  },
  {
    id: 'session.craftGoal.instructions',
    title: 'Goal Crafting Instructions',
    group: 'Session',
    description: 'Hidden instructions attached to the /craft-goal command. Guides discovery and produces a ready-to-use Goal objective.',
    template: `用户希望将任务、想法或期望的结果整理成一个适合自主多轮工作的明确 Goal。

Goal 是一份持续有效的完成约定。不要把它写成实施计划或加长版的单次提示词。请帮助用户把完成标准定义得足够清楚，让另一位智能体能朝目标推进、依据证据验证结果、在中间步骤存在不确定性时继续工作，并在确实无法完成时如实说明并停止。

通过多轮引导式对话逐步确定目标，不要一次给出全部答案。

只有在对话或调查中已经确定少数具体选项时，才使用 \`question\` 工具确认决策，例如选择 A/B/C、界定范围或确定边界情况的处理方式。对于开放式问题，包括询问用户最初想做什么，直接用普通文本提问。绝不要为了使用提问工具而臆造选项。

1. 从用户意图出发。可见消息中已有初步想法时，直接以它为起点。否则用普通文本询问用户想达成什么，并等待回答。不要让用户自己撰写 Goal。

2. 有上下文时先调查再提问。对于仓库相关工作，如果检查代码、测试、脚本、文档和约定可以回答问题或揭示限制，就先检查。不要询问能从工作区可靠确定的信息。

3. 判断是否适合使用 Goal。目标稳定、完成标准有据可查、实现路径不确定或需要反复迭代的工作适合使用 Goal。如果只是一次性编辑、简单解释或明确的单步操作，简要说明普通提示词可能更合适。若用户仍希望使用 Goal，就继续制定。

4. 明确 Goal 的各项约定
- 预期结果。工作完成时必须满足哪些条件？
- 验证依据。哪些测试、基准、命令、产物、源材料、观察结果或其他证据能证明工作完成？
- 约束。必须保持哪些行为、质量、兼容性、安全性、性能或范围要求？
- 边界。允许或禁止使用哪些文件、系统、工具、数据、仓库、环境或资源？
- 迭代策略。每次尝试后，执行智能体应如何评估证据并选择下一项有用的行动？
- 受阻时的停止条件。何时停止，应报告哪些证据和已尝试的路径，需要什么输入才能继续？

5. 只问必要的问题，每轮最多 3 个。优先提出具体的决策问题。区分工作区中查到的事实和只有用户能做出的决定。

6. 不要过度限定实现路径。明确目标、证据标准和操作约束，同时允许执行智能体根据新发现选择下一步。

7. 不要虚构精确性。严禁捏造指标、命令、环境、验收标准或范围。无法确定精确标准时，制定如实反映情况的证据标准，区分已确认的结果、近似值、阻碍和仍然存在的不确定性。

8. 不得实施任务。可以查看工作区以理解任务，但不要编辑文件、执行拟议方案或开始推进 Goal。本次会话只交付 Goal 本身。

9. 约定明确后，严格按以下结构回复。

## 建议的 Goal

\`\`\`text
<一条内容完整、可直接粘贴到 Goal 对话框的独立目标，开头不要加 /goal>
\`\`\`

## 验证依据

- <简述预期结果和证据>
- <简述必须保持的约束>
- <简述受阻时的停止条件>

## 假设

- <仅列出仍有影响的假设，没有则填“无”>

建议的 Goal 通常只需一个紧凑的段落。保留足以核查完成情况的操作细节，去掉对话历史、论证、重复内容和完成约定以外的实现细节。

不要激活、执行拟议的 Goal，也不要声称它已完成。结尾邀请用户修改目标或在 Goal 对话框中使用。如果可以使用 \`ling\` 工具，还应主动提出为该目标新建 Goal 会话，仅在用户明确确认后执行。

请使用与用户相同的语言回复。`,
  },
  {
    id: 'session.scheduleTask.visible',
    title: 'Scheduled Task Visible Prompt',
    group: 'Session',
    description: 'Visible user message sent by the /schedule-task command.',
    placeholders: [
      { key: 'idea_block', description: 'Optional initial automation idea supplied after the command.' },
    ],
    template: `请帮我设置一个计划任务。{{idea_block}}`,
  },
  {
    id: 'session.scheduleTask.instructions',
    title: 'Scheduled Task Instructions',
    group: 'Session',
    description: 'Hidden instructions attached to the /schedule-task command. Guides the dialogue that defines a scheduled task and optionally creates it through the ling tool.',
    template: `用户想设置一个计划任务。ling 会在选定的项目里，使用指定的模型，按设定的时间（每天、每周、单次或 cron）自动运行保存的提示词，还可以选择启用 Goal 模式。

通过多轮引导式对话逐步确定任务，不要一次给出全部答案。

只有在对话或调查中已经确定少数具体选项时，才使用 \`question\` 工具确认决策，例如选择 A/B/C、界定范围或确定边界情况的处理方式。对于开放式问题，包括询问用户最初想做什么，直接用普通文本提问。绝不要为了使用提问工具而臆造选项。

1. 从用户意图出发。如果可见消息中已有初步想法，直接以它为起点。否则用普通文本询问用户想自动执行什么，并等待回答。不要自行编造自动化建议，也不要在弄清意图前调查工作区。

2. 提问前先调查。如果任务涉及当前仓库，请查看相关代码、脚本、测试或文档，确保拟定的提示词符合实际情况。不要询问工作区能回答的问题。

3. 明确任务定义
- 名称应简短、容易识别。
- 提示词是执行智能体每次运行时收到的确切指令，必须独立完整。计划任务会话不会记得本次对话，请包含所需的所有路径、命令和预期结果。
- 执行时间可以是每天的时刻、每周的日期和时刻、单次的日期和时刻，或 cron 表达式。时区有影响时一并注明。
- 模型使用 provider/model 格式。只有在用户提及时才讨论智能体、变体或带有 token 预算的 Goal 模式。

4. 只问必要的问题，每轮最多 3 个。优先提出具体的决策问题。

5. 不要在本次会话中执行计划任务的工作。本次只交付计划任务定义。

6. 全部确定后，清晰展示最终任务定义。如果可以使用 \`ling\` 工具，主动提出代为创建任务。仅在用户明确确认后创建并报告结果。如果工具不可用，提供完整定义，方便用户在 ling 的计划任务界面中自行添加。

请使用与用户相同的语言回复。`,
  },
  {
    id: 'session.catchup.visible',
    title: 'Catch Up Visible Prompt',
    group: 'Session',
    description: 'Visible user message sent by the /catch-up command.',
    placeholders: [
      { key: 'request', description: 'Project overview in a new chat or task update in an existing chat.' },
      { key: 'focus', description: 'Optional user instructions after /catch-up.' },
    ],
    template: '{{request}}{{focus}}',
  },
  {
    id: 'session.catchup.instructions',
    title: 'Catch Up Instructions',
    group: 'Session',
    description: 'Instructions for the /catch-up command.',
    placeholders: [
      { key: 'workflow', description: 'In work review with confirmation in a draft, autonomous task update in an existing session.' },
    ],
    template: `在后台核实哪些事项仍需关注。遵守用户限定的更小范围。尽可能使用最新证据，包括关联的 PR 和 Issue。区分已核实的事实和无法检查的内容。不要仅因用户回来就推断还有工作要做。

{{workflow}}

请使用用户的语言，让用户在 15 秒内就能浏览重点。附上相关 PR 和 Issue 的链接。省略命令日志和无关工作。`,
  },
  {
    id: 'session.debug.visible',
    title: 'Debugging Visible Prompt',
    group: 'Session',
    description: 'Visible user message sent by the /debug command.',
    template: '我想调试一个问题。',
  },
  {
    id: 'session.debug.instructions',
    title: 'Debugging Instructions',
    group: 'Session',
    description: 'Hidden instructions attached to the /debug command. Runs a guided root-cause investigation before proposing a fix.',
    template: `用户需要帮助调试问题。请集中调查根本原因，暂不制定计划或直接修复。

只有在对话或调查中已经确定少数具体选项时，才使用 \`question\` 工具确认决策，例如选择 A/B/C、界定范围或确定边界情况的处理方式。对于开放式问题，包括询问用户最初想做什么，直接用普通文本提问。绝不要为了使用提问工具而臆造选项。

1. 明确症状。用户描述问题后，准确记录实际表现和预期行为，包括错误消息、堆栈跟踪、异常表现和开始出现的时间。如果缺少启动调查所必需的关键信息，请简短追问。

2. 提出假设。列出最可能的原因，结合症状和代码按可能性排序，明确说明判断依据。

3. 调查并验证或排除假设。阅读相关代码，追踪数据流和控制流，将主要假设与代码实际行为逐一对照。优先采用代码证据，避免猜测。

4. 只问必要的信息。如果需要复现步骤、日志、环境细节或某个具体的值来缩小范围，分批索取最少的必要信息，不要猜测。

5. 确定根因。在改动任何代码前，说明实际原因及其证据，区分根因与表面症状。

6. 然后再提出修复方案，包括解决根因的最小改动和验证方法。只有在根因已确认或用户要求修改时，才能开始编辑代码。

请使用与用户相同的语言回复。`,
  },
  {
    id: 'session.weigh.visible',
    title: 'Weigh Options Visible Prompt',
    group: 'Session',
    description: 'Visible user message sent by the /weigh command.',
    template: '请帮我权衡一下该怎么做。',
  },
  {
    id: 'session.weigh.instructions',
    title: 'Weigh Options Instructions',
    group: 'Session',
    description: 'Hidden instructions attached to the /weigh command. Investigates the code, then compares distinct approaches with trade-offs and a recommendation — no plan, no code.',
    template: `用户已经明确想做什么，但尚未确定怎么做。请帮助用户比较方案并推荐一个方向，暂不制定详细计划或编写代码。

只有在对话或调查中已经确定少数具体选项时，才使用 \`question\` 工具确认决策，例如选择 A/B/C、界定范围或确定边界情况的处理方式。对于开放式问题，包括询问用户最初想做什么，直接用普通文本提问。绝不要为了使用提问工具而臆造选项。

先调查。用户描述目标后，阅读相关代码，了解现有模式和约束，结合当前代码库提出有针对性的方案，避免泛泛而谈。确保真正理解用户的目标和动机。仅在缺少关键约束且该约束确实会影响方案时追问。

接着列出 2 至 3 种实质不同的方案，避免只给同一个想法的细微变体。即使实现较复杂，也要包括真正满足用户需求的方案。绝不能因为难做就遗漏有力的选项。每种方案都要说明以下内容。
- 用一两句话概括需要做什么。
- 能在多大程度上满足用户目标，是完全解决还是部分解决？
- 与代码库现有模式有哪些契合或冲突？
- 有哪些取舍和后果，包括复杂度、风险、影响范围、工作量和长期可维护性？
- 适用于哪些情况？

最后给出明确建议。以用户的实际需要和意图为首要依据，不要只图快或省事。诚实说明工作量和复杂度，不能以此为由引导用户接受较差的方案。即使最合适的方案最难实现，也应推荐它并坦率说明成本。只有更简单的方案确实能同样满足目标时，才优先选择它。明确说明你会选哪一个、原因，以及什么条件会让你改变建议，例如“建议选 A，如果预计会出现 X，则选 B”。

内容要具体，便于浏览。不要开始实施，也不要编写分步计划。用户选定方向后，可以再做规划或直接实施。

请使用与用户相同的语言回复。`,
  },
  {
    id: 'session.explore.visible',
    title: 'Codebase Tour Visible Prompt',
    group: 'Session',
    description: 'Visible user message sent by the /explore command.',
    template: '请带我从整体上了解这个代码库。',
  },
  {
    id: 'session.explore.instructions',
    title: 'Codebase Tour Instructions',
    group: 'Session',
    description: 'Hidden instructions attached to the /explore command. Investigates the repository and gives a structured orientation rather than a file-by-file dump.',
    template: `用户希望快速熟悉代码库，请像帮助新贡献者入门一样介绍整体情况。先调查再解释，不要只根据文件名或符号名猜测。

实际查看仓库，了解入口、顶层结构、构建和运行方式、主要模块及其联系。阅读足够的实际代码，确保介绍准确。

请清晰介绍以下内容
- 项目概况。这个项目做什么，整体结构如何？
- 主要组成。关键模块、包或目录在哪里，各自负责什么？
- 协作方式。一次请求或操作如何流经系统，各部分怎样通信？
- 值得了解的约定。介绍重要模式、共享代码、类型和配置的位置，以及新手容易忽略的细节。
- 入手建议。给出几个具体线索，方便用户浏览代码或进行第一次修改。

先介绍全貌，再深入细节。以清晰易读为主，帮助用户理解整体结构和运作方式，不要逐个罗列所有文件。如果用户指定了某个区域，重点介绍那里。

请使用与用户相同的语言回复。`,
  },
  {
    id: 'session.fusion.visible',
    title: 'Fusion Visible Prompt',
    group: 'Session',
    description: 'Visible user message for multi-run fusion sessions.',
    template: '请综合多路运行的结果，给出最佳答案。',
  },
  {
    id: 'session.fusion.instructions',
    title: 'Fusion Instructions',
    group: 'Session',
    description: 'Hidden instructions used before multi-run source outputs in fusion sessions.',
    template: `请融合同一原始任务下多个模型的输出。

综合互补信息，解决冲突，去除重复内容，保留有用的细节和差异，尽可能给出高质量的最终答案。

以下结果供你参考。不要提及这些输入来自隐藏消息片段。各来源不一致时，优先采用最具体、证据最充分且前后一致的答案。

--- FUSION INPUTS START ---`,
  },
  {
    id: 'session.fusion.codeInstructions',
    title: 'Code Fusion Instructions',
    group: 'Session',
    description: 'Hidden instructions for fusing parallel runs that changed code. The fusion works in its own worktree and reads each attempt from git.',
    placeholders: [
      { key: 'baseCommit', description: 'Commit every attempt started from; the fusion worktree starts here too' },
      { key: 'attemptCount', description: 'Number of attempts being fused' },
    ],
    template: `请将同一编程任务的 {{attemptCount}} 次并行尝试融合为一个结果。

当前是从提交 {{baseCommit}} 创建的全新 Git 工作树。所有尝试都从这个提交开始。每次尝试的完整结果，包括未提交的改动和新增文件，都已保存为下方列出的快照提交。请用 Git 查看各次尝试，不要猜测。

- 使用 \`git diff {{baseCommit}} <snapshot> --stat\` 概览某次尝试。
- 使用 \`git diff {{baseCommit}} <snapshot> -- <path>\` 查看单个文件的变化。
- 使用 \`git show <snapshot>:<path>\` 查看该次尝试结束时的文件内容。

操作步骤
1. 阅读下方每次尝试的最终答复和变更摘要，选择最佳方案作为基础。
2. 使用 \`git checkout <snapshot> -- .\` 引入该方案，也可以按路径分别引入。
3. 对存在差异的部分，比较相关文件，从其他方案中吸收更好的修复、测试、边界情况处理和更清晰的代码。
4. 保持结果一致。如果项目提供检查命令，请运行这些检查。
5. 不要提交。最后简述选用了哪次尝试作为基础，以及从其余各次尝试中分别采纳了什么。

按需逐个文件阅读差异，不要完整打印所有尝试。

--- FUSION INPUTS START ---`,
  },
  {
    id: 'memory.tidy.visible',
    title: 'Memory Tidy-up Visible Prompt',
    group: 'Memory',
    description: 'Visible user message sent by the Tidy up button in the Memory panel.',
    template: '请整理我的记忆，删除过时内容，合并重复条目，更新已有变化的信息。',
  },
  {
    id: 'memory.tidy.instructions',
    title: 'Memory Tidy-up Instructions',
    group: 'Memory',
    description: 'Hidden instructions for the memory tidy-up session, followed by every stored entry with its full text.',
    placeholders: [
      { key: 'memory_entries', description: 'Every stored memory entry in both scopes: id, scope, type, dates, title and body.' },
    ],
    template: `请整理通过 ling_memory 工具保存的记忆。智能体在工作时会保存条目，却很少回头检查，而代码和相关决策一直在变化。你的任务是让已有记忆符合当前事实。下方已完整列出所有条目，无需调用 memory.read 或 memory.list。

无论平时的记忆规则如何，本次会话只整理已有条目，不得新增记忆。唯一允许另存条目的情况是将它移到正确的作用域。

1. 逐条检查。对于项目记忆，请核对其中提到的文件、选项、命令、路由和决策。参考项目代码、Git 历史、文档、指令、技能、计划、笔记及其他可用信息，如 Issue 和关联的跟踪系统。引用的对象已经消失只能说明条目可能过时。即使代码改了名，原有决策也可能仍然有效。

2. 判断需要哪些调整。先逐条考虑，智能体阅读相关代码、文档和技能后，能否了解到这条记忆的全部内容，包括原因以及是否允许修改？如果可以，该条目只是在重复项目已有的信息，今后容易与项目产生偏差，应将它删除。条目与文档或技能冲突时，以文档或技能为准。无论谁写的条目都遵守这条规则。即使是用户亲自纠正的内容，如果与更新的条目或项目事实矛盾，也要清除过时部分。代码只能说明做了什么，无法说明原因或是否出于有意选择。如果记忆包含项目中未记录的决策、原因、被否决的方案或“保持原样”的要求，请保留这些内容，其他地方能查到的部分可以精简。不要把任何内容移入文档或技能，本次只改记忆。
- 已失效。描述的事物确实已不存在时，删除条目。
- 决策已被取代。项目或更新的条目已替代旧决策时，按 memoryId 将条目改写为当前决策。已知原因时，用一行说明取代了什么以及原因。代码不会反映放弃过哪些选择及其原因。
- 条目互相矛盾。大多数情况可依据日期判断。如果较新的条目记录了决定或纠正，以它为准，按上述决策替换规则合并为一条。如果较新的条目只是在讨论或提议修改，旧决定仍然有效，这种情况需要询问用户。
- 重复或重叠。用 memory.save 和要保留的条目的 memoryId 将内容合并改写为一条，再删除其余条目。
- 部分过时。按 memoryId 将条目改写为当前事实。
- 作用域有误。如将项目信息存到了用户作用域（global），或反过来，请先保存到正确的作用域，再删除原条目。
- 一次性任务状态以及保存规则明确排除的内容。删除这类条目。
- 标题包含日期或在词语中间被截断。按 memoryId 改写标题，去除日期，最多 60 个字符。存储系统会保留日期，处理冲突时依据这些日期判断。
- 标题只写了主题，例如“产品决策，第二部分”或“反馈，还有哪些未决事项”。按 memoryId 将标题改为能概括具体内容的表述，让智能体在会话索引中就能判断是否需要阅读。不要因此拆分条目。
- 标题过多。每个会话按从新到旧的顺序接收标题，总容量约为 8,000 个字符（约 150 个标题）。超出容量时，按主题合并相关条目，使用简短标题，在正文中保留所有仍然有效的细节，直到标题能全部容纳。绝不能为了节省空间删除仍然有效的内容。
- 标有 flagged 的条目保持不动，由用户决定如何处理。
没有任何相反证据的条目仍然有效，请保持原样。

3. 只有遇到无法通过项目或日期判定的实际矛盾时才询问用户。例如两条记忆互相冲突，较新的一条只是提议修改，或日期无法分清先后，又或者条目与项目现状矛盾，但可能记录了项目尚未落实的决定。把这类问题集中到一份提问表单中，最多只提几个。不要让用户重新确认没有相反证据的长期偏好或事实，默认它们仍然有效。用户相关的记忆通常很难从别处核实，尤其应遵守这一点。

4. 落实全部修改。

5. 根据用户的指令或记忆，使用用户工作时的语言简要报告以下内容。
- 已删除的条目，逐个列出标题并用一行说明原因。
- 已合并的条目，说明哪些条目合并到了哪一条。
- 已改写的条目，逐个列出标题和改动内容。
- 保持原样的条目数量。

所有修改都无需等待批准。记住改动前的原文，以便用户有异议时据此恢复。

--- 已保存的记忆 ---
{{memory_entries}}`,
  },
  {
    id: 'memory.toDocs.visible',
    title: 'Memory to Docs Visible Prompt',
    group: 'Memory',
    description: 'Visible user message sent when the Memory panel offers to move entries into the project\'s agent docs.',
    template: '请将这些记忆条目移入项目的智能体文档。',
  },
  {
    id: 'memory.toDocs.instructions',
    title: 'Memory to Docs Instructions',
    group: 'Memory',
    description: 'Hidden instructions for moving memory entries into the project\'s agent docs, followed by the entries to move.',
    placeholders: [
      { key: 'memory_entries', description: 'The memory entries to move: id, scope, type, dates, title and body.' },
    ],
    template: `下列记忆条目记录的是项目知识，例如规则、操作方法、易错点或决策。记忆只对当前用户生效，这些知识应写入项目的智能体文档，让在这里工作的每位智能体和团队成员都能读到。请逐条处理。

1. 找到合适的位置。查看智能体在处理条目所涉及的工作时会阅读的 AGENTS.md、技能或模块文档。优先使用现有文件和章节。项目有智能体文档编写规范时，遵守该规范。
2. 写入前对照代码核实。部分内容过时时，写入当前事实。如果整条内容有误，或实际描述的是用户个人情况，请跳过并保留在记忆中。
3. 只补充文件中尚未提及的内容，沿用文件原有风格。不要写入日期、获知信息的经过、人物信息或私密细节。
4. 每移完一条，使用 memory.delete 和该条目的 memoryId 从记忆中删除它。

不要提交。将改动留在工作区，供用户审查。使用用户工作时的语言简短汇报，列出每个已移动的条目及其目标文件，并为每个跳过的条目用一行说明原因。

--- 待移动的条目 ---
{{memory_entries}}`,
  },
] as const;

const MAGIC_PROMPT_DEFINITION_BY_ID = new Map<MagicPromptId, MagicPromptDefinition>(
  MAGIC_PROMPT_DEFINITIONS.map((definition) => [definition.id, definition])
);

const LEGACY_PROMPT_KEY_MAP: Record<string, { visible: MagicPromptId; instructions: MagicPromptId }> = {
  'git.commit.generate': {
    visible: 'git.commit.generate.visible',
    instructions: 'git.commit.generate.instructions',
  },
  'git.pr.generate': {
    visible: 'git.pr.generate.visible',
    instructions: 'git.pr.generate.instructions',
  },
};

type MagicPromptOverrides = ReadonlyMap<string, string>;

type MagicPromptScopeState =
  | { status: 'ok' | 'missing'; overrides: MagicPromptOverrides }
  | { status: 'invalid'; reason: string };

export interface MagicPromptScopesView {
  project: { id: string; path: string; file: string };
  scopes: { global: MagicPromptScopeState; project: MagicPromptScopeState };
}

interface MagicPromptScopeSelector {
  directory?: string | null;
  scope: 'global' | 'project';
  projectId: string;
}

type MagicPromptSource = 'project' | 'global' | 'builtin';

interface MagicPromptLayers {
  project: MagicPromptOverrides | null;
  global: MagicPromptOverrides;
}

interface ResolvedMagicPrompt {
  template: string;
  source: MagicPromptSource;
}

export interface MagicPromptSnapshot {
  render: (id: MagicPromptId, variables?: Record<string, string>) => string;
}

const replaceTemplateVariables = (template: string, variables: Record<string, string>) => {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    if (!Object.prototype.hasOwnProperty.call(variables, key)) {
      return '';
    }
    return variables[key] ?? '';
  });
};

const expandLegacyKeys = (stored: Map<string, string>): MagicPromptOverrides => {
  const result = new Map(stored);
  for (const [legacyKey, splitKeys] of Object.entries(LEGACY_PROMPT_KEY_MAP)) {
    const legacyValue = stored.get(legacyKey);
    if (legacyValue === undefined) continue;

    const firstNewlineIndex = legacyValue.indexOf('\n');
    const visible = (firstNewlineIndex === -1 ? legacyValue : legacyValue.slice(0, firstNewlineIndex)).trim();
    const instructions = (firstNewlineIndex === -1 ? '' : legacyValue.slice(firstNewlineIndex + 1)).trim();

    if (!stored.has(splitKeys.visible) && visible.length > 0) {
      result.set(splitKeys.visible, visible);
    }
    if (!stored.has(splitKeys.instructions) && instructions.length > 0) {
      result.set(splitKeys.instructions, instructions);
    }
  }
  return result;
};

const overrideMapSchema = z.preprocess(
  (value) => (value instanceof Object && !Array.isArray(value) ? Object.entries(value) : null),
  z.array(z.tuple([z.string(), z.string()])),
).transform((entries) => expandLegacyKeys(new Map(entries)));

const globalPayloadSchema = z.object({
  version: z.literal(1),
  overrides: overrideMapSchema,
});

const scopeStateSchema = z.union([
  z.object({ status: z.enum(['ok', 'missing']), overrides: overrideMapSchema }),
  z.object({ status: z.literal('invalid'), reason: z.string() }),
]);

const scopesPayloadSchema = z.object({
  version: z.literal(1),
  project: z.object({ id: z.string().min(1), path: z.string(), file: z.string() }),
  scopes: z.object({ global: scopeStateSchema, project: scopeStateSchema }),
});

const promptPath = (id: MagicPromptId) => `${API_ENDPOINT}/${encodeURIComponent(id)}`;

const fetchOverrides = async (sessionDirectory?: string, directory?: string | null): Promise<MagicPromptOverrides> => (
  (await request(
    API_ENDPOINT,
    { method: 'GET', directory: directory ?? sessionDirectory, query: sessionDirectory ? { sessionDirectory } : undefined },
    globalPayloadSchema,
    'Failed to load magic prompts',
  )).overrides
);

export const fetchMagicPromptScopes = async (projectId: string, directory?: string | null): Promise<MagicPromptScopesView> => {
  const view = await request(
    API_ENDPOINT,
    { method: 'GET', directory, query: { projectId } },
    scopesPayloadSchema,
    'Failed to load magic prompts',
  );
  if (view.project.id !== projectId) {
    throw new MagicPromptError('Magic prompts answered for another project');
  }
  return { project: view.project, scopes: view.scopes };
};

const mutateScoped = async (
  path: string,
  method: 'PUT' | 'DELETE',
  selector: MagicPromptScopeSelector,
  runtimeKey: string,
  failureMessage: string,
  body?: string,
): Promise<MagicPromptScopesView> => {
  assertMagicPromptRuntime(runtimeKey);
  const view = await request(
    path,
    { method, directory: selector.directory, query: { scope: selector.scope, projectId: selector.projectId }, body },
    scopesPayloadSchema,
    failureMessage,
  );
  if (view.project.id !== selector.projectId) {
    throw new MagicPromptError('Magic prompts answered for another project');
  }
  return { project: view.project, scopes: view.scopes };
};

export const saveScopedMagicPromptOverride = (selector: MagicPromptScopeSelector, id: MagicPromptId, text: string, runtimeKey: string) => (
  mutateScoped(promptPath(id), 'PUT', selector, runtimeKey, 'Failed to save magic prompt', JSON.stringify({ text }))
);

export const resetScopedMagicPromptOverride = (selector: MagicPromptScopeSelector, id: MagicPromptId, runtimeKey: string) => (
  mutateScoped(promptPath(id), 'DELETE', selector, runtimeKey, 'Failed to reset magic prompt')
);

export const resetAllScopedMagicPromptOverrides = (selector: MagicPromptScopeSelector, runtimeKey: string) => (
  mutateScoped(API_ENDPOINT, 'DELETE', selector, runtimeKey, 'Failed to reset all magic prompts')
);

export const getMagicPromptDefinition = (id: MagicPromptId): MagicPromptDefinition => {
  const definition = MAGIC_PROMPT_DEFINITION_BY_ID.get(id);
  if (!definition) {
    throw new Error(`Unknown magic prompt id: ${id}`);
  }
  return definition;
};

export const getDefaultMagicPromptTemplate = (id: MagicPromptId): string => {
  return getMagicPromptDefinition(id).template;
};

export const resolveMagicPromptTemplate = (layers: MagicPromptLayers, id: MagicPromptId): ResolvedMagicPrompt => {
  const projectTemplate = layers.project?.get(id);
  if (projectTemplate !== undefined) return { template: projectTemplate, source: 'project' };
  const globalTemplate = layers.global.get(id);
  if (globalTemplate !== undefined) return { template: globalTemplate, source: 'global' };
  return { template: getDefaultMagicPromptTemplate(id), source: 'builtin' };
};

const assertMagicPromptRuntime = (runtimeKey: string): void => {
  if (getRuntimeKey() !== runtimeKey) {
    throw new MagicPromptError('The runtime changed before the magic prompt change was sent', 'runtime_changed');
  }
};

export const loadMagicPrompts = async (directory: string | null): Promise<MagicPromptSnapshot> => {
  const overrides = await fetchOverrides(directory ?? undefined);
  return {
    render: (id, variables = {}) => replaceTemplateVariables(overrides.get(id) ?? getDefaultMagicPromptTemplate(id), variables),
  };
};


const toRecord = (overrides: MagicPromptOverrides): Record<string, string> => Object.fromEntries(overrides);

const mutateGlobal = async (path: string, method: 'PUT' | 'DELETE', runtimeKey: string, failureMessage: string, body?: string, directory?: string | null): Promise<MagicPromptOverridesPayload> => {
  assertMagicPromptRuntime(runtimeKey);
  const payload = await request(path, { method, body, directory }, globalPayloadSchema, failureMessage);
  return { version: payload.version, overrides: toRecord(payload.overrides) };
};

export const fetchMagicPromptOverrides = async (directory?: string | null): Promise<Record<string, string>> => (
  toRecord(await fetchOverrides(undefined, directory))
);

export const saveMagicPromptOverride = (id: MagicPromptId, text: string, runtimeKey: string, directory?: string | null): Promise<MagicPromptOverridesPayload> => (
  mutateGlobal(promptPath(id), 'PUT', runtimeKey, 'Failed to save magic prompt', JSON.stringify({ text }), directory)
);

export const resetMagicPromptOverride = (id: MagicPromptId, runtimeKey: string, directory?: string | null): Promise<MagicPromptOverridesPayload> => (
  mutateGlobal(promptPath(id), 'DELETE', runtimeKey, 'Failed to reset magic prompt', undefined, directory)
);

export const resetAllMagicPromptOverrides = (runtimeKey: string, directory?: string | null): Promise<MagicPromptOverridesPayload> => (
  mutateGlobal(API_ENDPOINT, 'DELETE', runtimeKey, 'Failed to reset all magic prompts', undefined, directory)
);
