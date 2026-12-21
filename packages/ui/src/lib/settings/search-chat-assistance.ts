import type { SettingsSearchItem } from './search';

export const CHAT_ASSISTANCE_SEARCH_ITEMS: readonly SettingsSearchItem[] = [
  {
    id: 'chat.session-recap',
    page: 'chat',
    titleKey: 'settings.ling.visual.field.sessionRecap',
    keywords: ['recap', 'assist', 'small model', 'summary'],
    isAvailable: (ctx) => !ctx.isVSCode,
  },
  {
    id: 'chat.session-assistance',
    page: 'chat',
    titleKey: 'settings.ling.visual.section.sessionAssistance',
    keywordsOutsideVSCode: ['recap', 'suggestion', 'subagent'],
  },
  {
    id: 'chat.session-suggestion',
    page: 'chat',
    titleKey: 'settings.ling.visual.field.sessionSuggestion',
    keywords: ['suggestion', 'assist', 'small model', 'follow up'],
    isAvailable: (ctx) => !ctx.isVSCode,
  },
  {
    id: 'chat.session-review-offer',
    page: 'chat',
    titleKey: 'settings.ling.visual.field.sessionReviewOffer',
    descriptionKey: 'settings.ling.visual.field.sessionReviewOfferInfo',
    keywords: ['review', 'walkthrough', 'changes', 'diff', 'jev', 'classification'],
    isAvailable: (ctx) => !ctx.isVSCode,
  },
];
