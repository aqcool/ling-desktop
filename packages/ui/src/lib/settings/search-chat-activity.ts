import type { SettingsSearchItem } from './search';

export const CHAT_ACTIVITY_SEARCH_ITEMS: readonly SettingsSearchItem[] = [
  {
    id: 'chat.tool-file-icons',
    page: 'chat',
    titleKey: 'settings.ling.visual.field.showToolFileIcons',
    keywords: ['tools', 'files', 'icons'],
  },
  {
    id: 'chat.keep-earlier-replies',
    page: 'chat',
    titleKey: 'settings.ling.visual.field.keepEarlierReplies',
    descriptionKey: 'settings.ling.visual.field.keepEarlierRepliesInfo',
    keywords: ['replies', 'background', 'fold', 'collapse', 'subagents'],
  },
  {
    id: 'chat.keep-step-notes',
    page: 'chat',
    titleKey: 'settings.ling.visual.field.keepStepNotes',
    descriptionKey: 'settings.ling.visual.field.keepStepNotesInfo',
    keywords: ['steps', 'notes', 'text', 'fold', 'collapse', 'activity'],
  },
  {
    id: 'chat.expand-all-steps',
    page: 'chat',
    titleKey: 'settings.ling.visual.field.expandAllSteps',
    descriptionKey: 'settings.ling.visual.field.expandAllStepsInfo',
    keywords: ['steps', 'expand', 'open', 'tools', 'activity', 'alt'],
  },
  {
    id: 'chat.changed-files',
    page: 'chat',
    titleKey: 'settings.ling.visual.field.showTurnChangedFiles',
    keywords: ['changed files', 'turns'],
  },
];
