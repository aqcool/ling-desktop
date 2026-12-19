/** Failed background cleanup remains actionable after the originating tab disappears. */
import { UiButton } from '@deepseek-ai/dsh-client-ui-components/client'
import type { ReactNode } from 'react'
import type { TerminalCloseFailure } from '@deepseek-ai/dsh-api-terminal-controller/client'
import type { WebTerminalId } from '@deepseek-ai/dsh-api-terminal-controller/types'
import type { HostObservable, InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from './locales.ts'

/** The model owns cleanup; this seat only shows failures and requests retries. */
export interface TerminalCleanupInjected {
  readonly hooks: { readonly closeFailures: HostObservable<readonly TerminalCloseFailure[]> }
  /** @param id - failed cleanup identity. */
  readonly retryClose: (id: WebTerminalId) => void
}

/**
 * Render failed cleanup tasks without recreating or blocking any sidebar tab.
 * @param props - root overlay hooks, retry command and localized copy.
 * @returns a compact alert stack, empty when no close has failed.
 */
export function TerminalCleanup({ useCloseFailures, retryClose, t }: PropsRuntime<'shell.overlay'> & PropsLocale<'sidebarTerminal'> & InjectFace<TerminalCleanupInjected>): ReactNode {
  const failures = useCloseFailures(value => value)
  if (failures.length === 0) return null
  return <div className="fixed right-5 bottom-5 grid gap-2 max-w-[min(440px,calc(100vw-40px))] pointer-events-auto">{failures.map((failure) => {
    const buttonHandlers = { onClick: () => { retryClose(failure.id) } }
    return <div key={failure.id} className="flex items-center gap-3 py-3 px-4 border border-solid border-input rounded-md text-foreground bg-background shadow-lg text-sm wrap-anywhere [&_button]:shrink-0 [&_button]:py-1 [&_button]:px-2 [&_button]:border [&_button]:border-solid [&_button]:border-input [&_button]:rounded-sm [&_button]:text-inherit [&_button]:bg-transparent [&_button]:cursor-pointer" role="alert">
      <span>{t('cleanupFailed', { title: failure.title, message: failure.message })}</span>
      <UiButton variant="ghost" size="sm" type="button" {...buttonHandlers}>{t('retry')}</UiButton>
    </div>
  })}</div>
}
