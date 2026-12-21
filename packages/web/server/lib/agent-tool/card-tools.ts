const support = 'globalThis[Symbol.for("ling.codemode.cards")] === true';
const cards = {
  ling_render: 'Show an HTML page or ask the user on an interactive card in chat',
  ling_secret: 'Ask privately for secrets or run a command with them. Never ask in chat text',
  ling_image: 'Generate or edit images when the user asks',
  ling_workflow: 'Check, run and manage multi-agent workflows',
};

const workflowReads = ['status', 'result', 'list', 'check'].flatMap((action) => [action, `workflow.${action}`]);

const cardGuard = (name: string) => {
  if (!Object.hasOwn(cards, name)) return '';
  const needsCard = name === 'ling_workflow'
    ? ` && !${JSON.stringify(workflowReads)}.includes(typeof input?.action === "string" ? input.action.trim() : "")`
    : '';
  return `if (context.codemode && !context.lingChatCard${needsCard}) throw new Error("${name} needs a visible chat card for this action. Script waits cannot show cards. Return {wake: 'reason'} and call it in chat, directly if offered or in a fresh execute.")`;
};

export const cardTool = (name: string, codeMode: boolean) => ({
  mode: Object.hasOwn(cards, name) ? support : String(codeMode),
  guard: cardGuard(name),
  result: name === 'ling_workflow'
    ? ', ...(context.lingChatCard && result.ok && args.action === "workflow.run" ? { runId: result.data?.runId } : {})'
    : name === 'ling_image'
      ? ', ...(context.lingChatCard && result.ok ? { images: result.data?.images?.map(({ path }) => ({ path })) } : {})'
      : '',
});

const catalog = {
  ...cards,
  ling: 'ling projects, sessions, worktrees and sidebar folders: dispatch a session, link a PR, list models, file in folders, move this session into a worktree (it can help when the checkout looks busy; ask unless the request already calls for separate work)',
  ling_schedule: 'Scheduled tasks: prompts ling runs on a schedule',
  ling_web: "ling's browser panel, to check your work by looking at it: open a page, read it, click and type",
  ling_memory: 'Memory that persists across sessions',
  ling_knowledge: "The project's notes, todos and plans. Add a todo when asked or when you stop with work left. Asked to save a plan, use knowledge.save with kind plan, in Plan mode too: Plan mode's ~/.opencode/plan is for when the user asks for a file, and Project knowledge does not show it",
  ling_notify: 'Notify the user outside the chat: when long work finishes and they have likely stepped away, when you are blocked on them, or when they asked to be told',
  ling_usage: 'Provider usage limits and reset times. Read it when the user asks about limits or usage, or when picking a model for work depends on them; never poll',
  ling_terminal: "ling's terminal panel, read-only: list a folder's terminals and read what one printed. Read it when the answer is in a terminal the user is looking at",
  ling_actions: "The project's actions, the commands the user saved to run the app: list them, run one, read its output, stop your own run",
};

export function toolNamespaces(enabled?: Record<keyof typeof catalog, boolean>) {
  const lines: string[] = [];
  const flags = enabled && new Map(Object.entries(enabled));
  for (const [name, description] of Object.entries(catalog)) {
    if (flags && !flags.get(name)) continue;
    const flag = name === 'ling' ? 'control' : name.replace('ling_', '');
    const conditions = flags ? [] : [`enabled.${flag}`];
    if (Object.hasOwn(cards, name)) conditions.push(support);
    const guard = conditions.length ? `if (${conditions.join(' && ')}) ` : '';
    lines.push(`    ${guard}tools.namespace(${JSON.stringify({ name, description })})\n`);
  }
  return lines;
}
