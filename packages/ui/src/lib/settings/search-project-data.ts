import type { SettingsSearchItem } from './search';

export const PROJECT_DATA_SEARCH_ITEMS: readonly SettingsSearchItem[] = [
  { id: 'projects.ai-language', page: 'projects', titleKey: 'settings.projects.ai.language', keywords: ['AI', 'language'] },
  { id: 'projects.ai-manager', page: 'projects', titleKey: 'settings.projects.ai.manager', keywords: ['AI', 'npm pnpm yarn bun'] },
  { id: 'projects.ai-dev', page: 'projects', titleKey: 'settings.projects.ai.dev', keywords: ['AI', 'dev'] },
  { id: 'projects.ai-instructions', page: 'projects', titleKey: 'settings.projects.ai.instructions', keywords: ['AI', 'prompt'] },
  {
    id: 'projects.notes-todos.repository',
    page: 'projects',
    titleKey: 'settings.projects.notesTodos.inRepository',
    descriptionKey: 'settings.projects.notesTodos.inRepositoryDescription',
    keywords: ['notes', 'todos', 'repository', 'git', 'sync', '.ling', 'notes-todos.json'],
    isAvailable: (ctx) => !ctx.isVSCode,
  },
];
