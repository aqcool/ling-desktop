import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-session-panel/client'
import { dictionaries, NS } from './locales.ts'
import { TaskMonitor } from './TaskMonitor.tsx'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    taskMonitor: keyof typeof dictionaries.zh
  }
}

/** Services providing the panel's session data, interaction state and appearance. */
export const inject = ['slots', 'locale', 'uiSession', 'uiSession.sessionStatus', 'theme']

/**
 * Contribute progress without counting the main Turn as a background job.
 * @param ctx - Client plugin scope.
 */
export function apply(ctx: Context): void {
  ctx.effect(() => ctx.locale.register(NS, dictionaries), 'ui-task-monitor: dictionaries')
  const t = ctx.locale.bind(NS)
  ctx.slots.inject('conversation.session.panel.section', () => ctx.slots.register({
    name: 'conversation.session.panel.section',
    id: 'task-progress',
    order: 400,
    label: () => t('title'),
    locale: NS,
  }, TaskMonitor))
}
