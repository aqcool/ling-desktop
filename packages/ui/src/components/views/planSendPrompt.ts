import type { MagicPromptSnapshot } from '@/lib/magicPrompts';
import { openParallelComposer } from '@/lib/multirun/openParallelComposer';
import type { ParallelRunPlan } from '@/stores/ui/types';

export type PlanSendAction = 'improve' | 'implement';

type PlanToSend = { title: string; path: string | null; content: string };

type PlanSendPrompt = { visiblePrompt: string; planSubstance: string };

const PLAN_WITHOUT_FILE_NOTE = '这份计划没有保存为仓库文件，因此没有文件路径。下方附有完整的最新内容，请以此为准。上文提到的计划文件实际保存在 ling 项目知识中，通过 ling 界面编辑。如果需要修订，请在聊天中给出修订后的计划文本，不要编辑文件。';

export const renderPlanSendPrompt = (prompts: MagicPromptSnapshot, action: PlanSendAction, plan: PlanToSend): PlanSendPrompt => {
  const visiblePrompt = prompts.render(
    action === 'improve' ? 'plan.improve.visible' : 'plan.implement.visible',
    { plan_title: plan.title },
  );
  const instructionsText = prompts.render(
    action === 'improve' ? 'plan.improve.instructions' : 'plan.implement.instructions',
    { plan_title: plan.title, plan_path: plan.path ?? '' },
  );
  const planSubstance = plan.path
    ? instructionsText
    : [instructionsText, '', PLAN_WITHOUT_FILE_NOTE, '', plan.content].join('\n');
  return { visiblePrompt, planSubstance };
};

export const openPlanInParallelComposer = (prompts: MagicPromptSnapshot, plan: PlanToSend, target: ParallelRunPlan): void => {
  const { visiblePrompt, planSubstance } = renderPlanSendPrompt(prompts, 'implement', plan);
  openParallelComposer(`${visiblePrompt}\n\n${planSubstance}`, { project: target.projectRef, isolate: true, plan: target });
};
