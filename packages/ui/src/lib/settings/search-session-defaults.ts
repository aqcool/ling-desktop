import { getChatsRoot } from '@/lib/chatDirectories';
import type { SettingsSearchItem } from './search';

export const SESSION_DEFAULTS_SEARCH_ITEMS: readonly SettingsSearchItem[] = [
  {
    id: 'sessions.default-model',
    page: 'sessions',
    titleKey: 'settings.ling.defaults.field.defaultModel',
    keywords: ['model', 'provider', 'new sessions', 'thinking', 'reasoning', 'variant'],
  },
  {
    id: 'sessions.fallback-model',
    page: 'sessions',
    titleKey: 'settings.ling.defaults.field.fallbackModel',
    descriptionKey: 'settings.ling.defaults.field.fallbackModelInfo',
    keywords: ['fallback', 'backup', 'usage limit', 'quota', 'rate limit', 'model', 'thinking'],
    isAvailable: (ctx) => !ctx.isVSCode,
  },
  {
    id: 'sessions.default-agent',
    page: 'sessions',
    titleKey: 'settings.ling.defaults.field.defaultAgent',
    keywords: ['agent', 'new sessions'],
  },
  {
    id: 'sessions.title-model',
    page: 'sessions',
    titleKey: 'settings.ling.defaults.titleModel.title',
    descriptionKey: 'settings.ling.defaults.titleModel.description',
    keywords: ['title', 'session title', 'title agent', 'naming', 'name', 'rename', 'model', 'override'],
    isAvailable: (ctx) => !ctx.isVSCode,
  },
  {
    id: 'sessions.chats-default-model',
    page: 'sessions',
    titleKey: 'settings.ling.defaults.field.chatsDefaultModel',
    keywords: ['chats', 'chat', 'model', 'provider', 'thinking', 'reasoning', 'variant', 'no project'],
    isAvailable: (ctx) => !ctx.isVSCode && getChatsRoot() !== null,
  },
  {
    id: 'sessions.chats-default-agent',
    page: 'sessions',
    titleKey: 'settings.ling.defaults.field.chatsDefaultAgent',
    keywords: ['chats', 'chat', 'agent', 'no project'],
    isAvailable: (ctx) => !ctx.isVSCode && getChatsRoot() !== null,
  },
];
