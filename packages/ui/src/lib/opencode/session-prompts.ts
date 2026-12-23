import type { MagicPromptDefinition, MagicPromptId } from '../magicPrompts';
import { reviewDefinitions } from './review-prompts';
import {
  buildCommandVariables,
  findMagicPromptCommand,
  canRunCommand,
} from '../../components/chat/composer/submit/slashCommands';

export const sessionDefinitions: readonly MagicPromptDefinition[] = [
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
    description:
      'Hidden instructions attached to the /summary command. Produces a non-destructive summary usable for handing off to a new session.',
    placeholders: [
      {
        key: 'topic_block',
        description: 'Pre-formatted topic focus paragraph, or empty string when no topic hint was given.',
      },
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
  ...reviewDefinitions,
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
    description:
      'Hidden instructions attached to the /plan-feature command. Runs a guided, batched-question dialogue that researches the code before producing an implementation plan.',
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
    placeholders: [{ key: 'idea_block', description: 'Optional initial task or idea supplied after the command.' }],
    template: `请帮我把一个想法或任务整理成清晰、可验证的 Goal。{{idea_block}}`,
  },
  {
    id: 'session.craftGoal.instructions',
    title: 'Goal Crafting Instructions',
    group: 'Session',
    description:
      'Hidden instructions attached to the /craft-goal command. Guides discovery and produces a ready-to-use Goal objective.',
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
    placeholders: [{ key: 'idea_block', description: 'Optional initial automation idea supplied after the command.' }],
    template: `请帮我设置一个计划任务。{{idea_block}}`,
  },
  {
    id: 'session.scheduleTask.instructions',
    title: 'Scheduled Task Instructions',
    group: 'Session',
    description:
      'Hidden instructions attached to the /schedule-task command. Guides the dialogue that defines a scheduled task and optionally creates it through the ling tool.',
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
      {
        key: 'workflow',
        description: 'In work review with confirmation in a draft, autonomous task update in an existing session.',
      },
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
    description:
      'Hidden instructions attached to the /debug command. Runs a guided root-cause investigation before proposing a fix.',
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
    description:
      'Hidden instructions attached to the /weigh command. Investigates the code, then compares distinct approaches with trade-offs and a recommendation — no plan, no code.',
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
    description:
      'Hidden instructions attached to the /explore command. Investigates the repository and gives a structured orientation rather than a file-by-file dump.',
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
];

export const replaceTemplateVariables = (template: string, variables: Record<string, string>) => {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    if (!Object.prototype.hasOwnProperty.call(variables, key)) {
      return '';
    }
    return variables[key] ?? '';
  });
};

export function fusionPrompts(overrides: Record<string,string>, code?: {baseCommit:string; attemptCount:string}) {
  const template = (id: MagicPromptId) => {
    const text = overrides[id] ?? sessionDefinitions.find(def => def.id === id)?.template;
    if (!text) throw new Error('Fusion prompt unavailable');
    return text;
  };
  return { text: template('session.fusion.visible'), instructions: code ? replaceTemplateVariables(template('session.fusion.codeInstructions'), code) : template('session.fusion.instructions') };
}

export function expandSessionCommand(
  name: string,
  argument: string,
  sessionID: string,
  overrides: Record<string, string>
) {
  const command = findMagicPromptCommand(name);
  if (!command || !canRunCommand(command, { hasSession: !!sessionID, hasDraft: !sessionID }))
    throw new Error('Command unavailable');
  const variables = buildCommandVariables(command, argument, sessionID || null);
  function render(key: MagicPromptId, vars: Record<string, string>) {
    const template = overrides[key] ?? sessionDefinitions.find((d) => d.id === key)?.template;
    if (!template) throw new Error('Command unavailable');
    return replaceTemplateVariables(template, vars);
  }
  const visible = render(command.visiblePrompt, variables.visible);
  return {
    text: !command.buildVariables && argument ? visible + '\n\n' + argument : visible,
    instructions: render(command.instructionsPrompt, variables.instructions),
  };
}
