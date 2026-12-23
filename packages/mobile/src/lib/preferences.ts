export const hostItems = ['providers', 'agent', 'extensions', 'skills', 'mcp', 'plugins', 'integrations'] as const;
export const appItems = ['engine', 'display', 'chatInput', 'notifications', 'voice', 'privacy', 'about'] as const;
export const sizes = { small: 14, normal: 16, large: 19 };
export const rates = ['0.8×', '1.0×', '1.2×'] as const;
export const extensions = ['routes', 'charts', 'clip'] as const;
export type Extension = (typeof extensions)[number];
export type Installation = 'enabled' | 'disabled' | 'absent';
export type Provider = { name: string; model: string };
export const appDefaults = {
  signedIn: false,
  sync: false,
  engine: true,
  autoStart: true,
  recents: true,
  size: 'normal' as keyof typeof sizes,
  opaque: false,
  quiet: false,
  enter: true,
  compact: false,
  alerts: true,
  ask: true,
  done: true,
  errors: true,
  hide: true,
  activity: true,
  language: 'auto' as 'auto' | '中文' | 'English',
  read: false,
  rate: '1.0×' as (typeof rates)[number],
  biometrics: false,
  cache: 48,
};
export const hostDefaults = {
  routing: false,
  budget: false,
  preference: '',
  readOnly: false,
  blockShell: false,
  installed: { routes: 'enabled', charts: 'disabled', clip: 'absent' } as Record<Extension, Installation>,
  organize: true,
  review: false,
  weekly: false,
  summary: true,
  translate: false,
  snippet: '请列出要点、负责人和下一步。',
  template: '审查此次改动，优先指出可能导致数据丢失的问题。',
  projectFiles: true,
  docs: false,
  server: '',
  serverOn: false,
  runtime: false,
  web: true,
  searchEngine: 'auto' as 'auto' | 'Brave' | 'Exa',
  github: false,
  calendar: false,
};
