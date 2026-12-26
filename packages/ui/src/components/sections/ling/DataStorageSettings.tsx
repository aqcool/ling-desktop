import React from 'react';
import { SettingsFieldRow, SettingsSection, SettingsStackedField, SETTINGS_HELPER_CLASS, SETTINGS_SELECT_ROW_TRIGGER_CLASS } from '@/components/sections/shared/SettingsSection';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useDesktopData } from '@/hooks/useDesktopData';
import type { StorageAction } from '@/lib/desktopData';
import { formatFileSize } from '@/lib/fileSize';
import { getCurrentIntlLocale, useI18n } from '@/lib/i18n';

const size = (bytes: number | null) => bytes === null ? '—' : formatFileSize(bytes) || '0 B';
const date = (id: string) => new Date(Number(id.slice(0, 13))).toLocaleString(getCurrentIntlLocale());

export function DataStorageSettings() {
  const { t } = useI18n();
  const { data, busy, failed, run } = useDesktopData();
  const [selected, select] = React.useState('');
  const [pending, confirm] = React.useState<StorageAction | null>(null);
  const backup = data?.backups.includes(selected) ? selected : data?.backups[0];
  const refresh = () => void run('inspect');
  const error = failed && <div role="alert" className="typography-ui-label text-[var(--status-error)]">
    {t('settings.storage.error')}
    <Button size="sm" variant="ghost" disabled={busy} onClick={refresh}>{t('settings.machineUnavailable.retry')}</Button>
  </div>;
  if (!data) return error || <p className={SETTINGS_HELPER_CLASS}>{t('settings.projects.actions.state.loading')}</p>;
  const choice = (action: StorageAction, label: string, disabled = false) => {
    if (pending !== action) return <Button size="sm" variant="outline" disabled={disabled || busy} onClick={() => confirm(action)}>{label}</Button>;
    return <div className="flex flex-wrap items-center gap-2">
      <span className="typography-ui-label">{label}</span>
      <Button size="sm" variant="ghost" onClick={() => confirm(null)}>{t('settings.common.actions.cancel')}</Button>
      <Button size="sm" disabled={disabled || busy} onClick={() => {
        confirm(null);
        void run(action, action === 'restore' ? backup : undefined);
      }}>{t('gitView.history.actions.confirmButton')}</Button>
    </div>;
  };
  return (
    <>
      {error}
      <SettingsSection>
        <SettingsFieldRow label={t('settings.ling.about.field.version')}>
          <span className="typography-ui-label">{data.packaged ? t('settings.storage.installed') : t('settings.storage.dev')} · {data.version}</span>
        </SettingsFieldRow>
        <SettingsStackedField controlClassName="max-w-none flex-col items-stretch" settingsItem="storage.folder" label={t('settings.storage.mode')}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <bdi className="select-text break-all typography-ui-label">{data.directory}</bdi>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void run('open')}>{t('settings.storage.folder')}</Button>
          </div>
          {!data.packaged && <p className={SETTINGS_HELPER_CLASS}>
            {data.shared ? t('settings.storage.shared') : t('settings.storage.separate')}
            {!data.canSwitch && ' · LING_DATA_DIR'}
          </p>}
          {data.peer && <p role="alert" className="typography-ui-label text-[var(--status-warning)]">{t('settings.storage.busy')}</p>}
          {data.canSwitch && <div className="flex flex-wrap gap-2">
            {choice('shared', t('settings.storage.shared'), !!data.restore || (data.shared && !data.next))}
            {choice('separate', t('settings.storage.separate'), !!data.restore)}
            {choice('copy', t('settings.storage.copy'), !!data.restore)}
          </div>}
          {data.canSwitch && <p className={SETTINGS_HELPER_CLASS}>{t('settings.storage.restart')}</p>}
          {data.next && <p role="status" className="break-all typography-ui-label text-[var(--status-info)]">→ <bdi>{data.next}</bdi></p>}
        </SettingsStackedField>
      </SettingsSection>
      <SettingsSection settingsItem="storage.backup" title={t('settings.storage.backup')} description={t('settings.storage.scope')}>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" disabled={busy} onClick={() => { select(''); void run('backup'); }}>{t('settings.storage.backup')}</Button>
          {backup && !data.restore && <>
            <Select value={backup} onValueChange={(value) => { select(value); confirm(null); }}>
              <SelectTrigger className={SETTINGS_SELECT_ROW_TRIGGER_CLASS} aria-label={t('settings.storage.backup')}><SelectValue>{date(backup)}</SelectValue></SelectTrigger>
              <SelectContent>
                {data.backups.map((id) => <SelectItem key={id} value={id}>{date(id)}</SelectItem>)}
              </SelectContent>
            </Select>
            {choice('restore', t('settings.storage.restorePending'), data.peer || !!data.next)}
          </>}
          {data.restore && <div role="status" className="typography-ui-label">
            {t('settings.storage.restorePending')} · {date(data.restore)}
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run('cancel')}>{t('settings.common.actions.cancel')}</Button>
          </div>}
        </div>
      </SettingsSection>
      <SettingsSection title={t('settings.storage.usage')} headerAction={
        <Button variant="ghost" size="sm" disabled={busy} onClick={refresh}>{t('desktopHostSwitcher.actions.refresh')}</Button>
      }>
        <SettingsFieldRow label={t('sessions.sidebar.footer.actions.settings')}>{size(data.settings)}</SettingsFieldRow>
        <SettingsFieldRow label={t('settings.storage.database')}>{size(data.database)}</SettingsFieldRow>
        <SettingsFieldRow label={t('settings.storage.drafts')}>{size(data.attachments)}</SettingsFieldRow>
        <SettingsFieldRow settingsItem="storage.cache" label={t('settings.storage.cache')} description={size(data.cache)}>
          {choice('clear', t('contextPanel.browser.clearCache'))}
        </SettingsFieldRow>
      </SettingsSection>
    </>
  );
}
