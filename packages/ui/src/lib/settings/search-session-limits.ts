import type { SettingsSearchItem } from './search';

export const SESSION_GOAL_SEARCH_ITEMS: readonly SettingsSearchItem[] = [
  {
    id: 'chat.session-goal',
    page: 'chat',
    titleKey: 'settings.ling.visual.field.sessionGoal',
    keywords: ['goal', 'objective', 'auto continue'],
    isAvailable: (ctx) => !ctx.isVSCode,
  },
  {
    id: 'chat.session-goal-checker',
    page: 'chat',
    titleKey: 'settings.ling.visual.goal.checkerLabel',
    keywords: ['goal', 'progress', 'check', 'jev', 'classification', 'small model'],
    isAvailable: (ctx) => !ctx.isVSCode,
  },
  {
    id: 'chat.session-goal-max-turns',
    page: 'chat',
    titleKey: 'settings.ling.visual.goal.maxTurnsLabel',
    keywords: ['goal', 'turns', 'limit', 'continuations', 'safety'],
    isAvailable: (ctx) => !ctx.isVSCode,
  },
  {
    id: 'chat.session-goal-audit-timeout',
    page: 'chat',
    titleKey: 'settings.ling.visual.goal.auditTimeoutLabel',
    keywords: ['goal', 'progress', 'check', 'timeout', 'wait', 'deadline', 'local model', 'slow'],
    isAvailable: (ctx) => !ctx.isVSCode,
  },
  {
    id: 'chat.session-goal-budget',
    page: 'chat',
    titleKey: 'settings.ling.visual.goal.budgetLabel',
    keywords: ['goal', 'budget', 'tokens', 'limit'],
    isAvailable: (ctx) => !ctx.isVSCode,
  },
];

export const SESSION_COST_SEARCH_ITEMS: readonly SettingsSearchItem[] = [
  {
    id: 'sessions.cost-alerts',
    page: 'sessions',
    titleKey: 'settings.ling.sessionCost.field.enabled',
    descriptionKey: 'settings.ling.sessionCost.field.enabledInfo',
    keywords: ['cost', 'spend', 'budget', 'price', 'usd', 'dollars', 'threshold', 'limit', 'alert'],
  },
];
