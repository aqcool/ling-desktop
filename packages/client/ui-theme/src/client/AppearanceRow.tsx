/** Color mode selector. Selection follows the preference, including system mode. */
import { UiButton } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { GlobalStandardProps, PropsLocale, PropsStore } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ThemePreference } from '../theme-settings.ts'
import type { ThemeKey } from './locales.ts'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type { createAppearanceRowStore } from './settings-store.ts'

/** Injected business face: the preference write (t rides the standard locale seat). */
export interface AppearanceRowInjected {
  /** Switch the theme preference. */
  setTheme: (id: ThemePreference) => void
}

/** Full component props: runtime share + store share + locale seat + injected face. */
export type AppearanceRowComponentProps =
  GlobalStandardProps & PropsStore<ReturnType<typeof createAppearanceRowStore>>
  & PropsLocale<'settings.theme'> & AppearanceRowInjected

const MODES: readonly { id: ThemePreference; labelKey: ThemeKey }[] = [
  { id: 'system', labelKey: 'appearance.system' },
  { id: 'light', labelKey: 'appearance.light' },
  { id: 'dark', labelKey: 'appearance.dark' },
]

/**
 * Render the Appearance row.
 * @param props - composed slot props.
 * @returns the row element tree.
 */
export function AppearanceRow({ t, setTheme, useStore }: AppearanceRowComponentProps) {
  const preference = useStore(s => s.preference)
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-border py-3 [&>:first-child]:flex-[1_1_240px] [&>:first-child]:min-w-0">
      <div>
        <div className="text-sm font-medium leading-5">{t('themeMode')}</div>
        <div className="mt-1 text-[13px] leading-5 text-muted-foreground">{t('themeModeDescription')}</div>
      </div>
      <div className="ml-auto flex min-w-0 flex-wrap justify-end gap-2" role="group" aria-label={t('themeMode')}>
        {MODES.map(({ id, labelKey }) => {
          const buttonHandlers = { onClick: () => { setTheme(id) } }
          return (
            <UiButton variant="outline" size="sm"
              key={id}
              type="button"
              className="h-auto w-23 flex-col gap-1.5 rounded-lg px-1.5 py-1.5 text-xs font-normal whitespace-normal aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:ring-1 aria-pressed:ring-primary"
              aria-pressed={preference === id}
              {...buttonHandlers}
            >
              <span className="flex h-12 w-full overflow-hidden rounded-md border border-neutral-300 dark:border-neutral-600" aria-hidden="true">
                {(id === 'system' ? ['light', 'dark'] : [id]).map(mode => (
                  <span key={mode} className={`flex min-w-0 flex-1 ${mode === 'dark' ? 'bg-neutral-900 text-neutral-400' : 'bg-white text-neutral-400'}`}>
                    <span className={`flex w-1/4 shrink-0 flex-col gap-1 px-1 pt-2 ${mode === 'dark' ? 'bg-neutral-800' : 'bg-neutral-100'}`}>
                      <span className="h-1 rounded-full bg-current opacity-70" />
                      <span className="h-0.5 rounded-full bg-current opacity-50" />
                      <span className="h-0.5 rounded-full bg-current opacity-50" />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-1 px-1.5 py-2">
                      <span className={`ml-auto h-1 w-3/5 rounded-full ${mode === 'dark' ? 'bg-neutral-400' : 'bg-neutral-500'}`} />
                      <span className="h-0.5 w-4/5 rounded-full bg-current opacity-70" />
                      <span className="h-0.5 w-3/5 rounded-full bg-current opacity-50" />
                      <span className="mt-auto h-2 rounded-sm border border-current opacity-60" />
                    </span>
                  </span>
                ))}
              </span>
              {t(labelKey)}
            </UiButton>
          )
        })}
      </div>
    </div>
  )
}
