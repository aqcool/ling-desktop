/** General settings row for the switch that offers action cards. */
import { useCallback, useState } from 'react'
import { UiSwitch, TooltipContent, UiButton, TooltipTrigger, UiTooltip, IconInfoOutlineRegular } from '@deepseek-ai/dsh-client-ui-components/client'
import type { ConfigFormSnapshot } from '@deepseek-ai/dsh-client-ui-settings/client'
import type { HostObservable, InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'

/** The Host `action-cards` field this row edits. */
export interface CardSettings {
  enabled: boolean
}

/** Accepted settings and the writer supplied by the plugin. */
export interface SettingsRowInjected {
  hooks: { cardSettings: HostObservable<ConfigFormSnapshot<CardSettings>> }
  /**
   * Write the switch.
   * @param enabled - requested value.
   * @returns whether the Host accepted it; transport failures reject.
   */
  setEnabled(enabled: boolean): Promise<boolean>
}

/**
 * Render the accepted value; a refused or failed write keeps it and shows an error.
 * @param props - settings hook, writer and localized copy.
 * @returns the General settings row.
 */
export function SettingsRow({ useCardSettings, setEnabled, t }:
  PropsRuntime<'settings.general.group.display.item'> & PropsLocale<'actionCards'> & InjectFace<SettingsRowInjected>) {
  const settings = useCardSettings(value => value)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const changeEnabled = useCallback((enabled: boolean): void => {
    setFailed(false)
    setBusy(true)
    void setEnabled(enabled).then((accepted) => { setFailed(!accepted) }, () => { setFailed(true) })
      .finally(() => { setBusy(false) })
  }, [setEnabled])
  return <div className="flex items-center justify-between gap-4 py-3">
    <div className="min-w-0 flex-1">
      <div className="text-sm font-medium leading-5 text-foreground">{t('settings.title')}</div>
      <div className="mt-1 flex items-center gap-1 text-[13px] leading-5 text-muted-foreground">
        <span>{t('settings.description')}</span>
        <UiTooltip delayMs={300} openOnClick>
          <TooltipTrigger asChild>
            <UiButton type="button" variant="ghost" size="icon-xs" aria-label={t('settings.detailsLabel')}>
              <IconInfoOutlineRegular size={11} aria-hidden="true" />
            </UiButton>
          </TooltipTrigger>
          <TooltipContent side="bottom" portal maxWidth={300}>{t('settings.details')}</TooltipContent>
        </UiTooltip>
      </div>
      {failed && <div className="mt-1 text-xs text-destructive" role="alert">{t('settings.error')}</div>}
    </div>
    <UiSwitch checked={settings.value?.enabled === true} aria-label={t('settings.title')}
      disabled={busy || settings.status !== 'ready' || !settings.writable}
      onCheckedChange={changeEnabled} />
  </div>
}
