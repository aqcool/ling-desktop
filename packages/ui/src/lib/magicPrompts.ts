import { sessionDefinitions, replaceTemplateVariables } from './opencode/session-prompts';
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

export interface MagicPromptDefinition {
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
  ...sessionDefinitions,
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
