/** General Settings control for shared developer-tool visibility and previews. */
import { useCallback, useState } from 'react'
import { UiSwitch } from '@deepseek-ai/dsh-client-ui-components/client'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'

/** Accepted setting and ordered mutation supplied by the settings owner. */
export interface DeveloperToolsRowInjected {
  hooks: { developerTools: ObservableSnapshot<boolean> }
  setEnabled(enabled: boolean): Promise<void>
}

/**
 * Render the developer-tool toggle.
 * @param props - accepted preference, writer and localized copy.
 * @returns the General Settings row.
 */
export function DeveloperToolsRow({ useDeveloperTools, setEnabled, t }:
  PropsRuntime<'settings.general.group.display.item'> & PropsLocale<'settings'> & InjectFace<DeveloperToolsRowInjected>) {
  const enabled = useDeveloperTools(value => value)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const changeEnabled = useCallback((next: boolean): void => {
    setFailed(false)
    setBusy(true)
    void setEnabled(next).catch(() => { setFailed(true) }).finally(() => { setBusy(false) })
  }, [setEnabled])
  return <div className="flex items-center justify-between gap-4 py-3">
    <div className="min-w-0 flex-1">
      <div className="text-sm font-medium leading-5 text-foreground">{t('developerTools.title')}</div>
      <div className="mt-1 text-[13px] leading-5 text-muted-foreground">{t('developerTools.description')}</div>
      {failed && <div className="mt-1 text-xs text-destructive" role="alert">{t('developerTools.error')}</div>}
    </div>
    <UiSwitch checked={enabled} disabled={busy} aria-label={t('developerTools.title')}
      onCheckedChange={changeEnabled} />
  </div>
}
