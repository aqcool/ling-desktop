import * as React from 'react';
import { Icon } from '@/components/icon/Icon';
import { Button } from '@/components/ui/button';
import { invokeDesktop } from '@/lib/desktop';
import { useI18n } from '@/lib/i18n';
import { SettingsCheckboxRow, SettingsFieldRow, SettingsSection } from '@/components/sections/shared/SettingsSection';

interface ComputerStatus {
  enabled: boolean;
  platform: string;
  ready: boolean;
  accessibility?: boolean;
  accessibilityLabel?: string;
  permissionApps?: { accessibility: string; screen: string };
  screen?: boolean;
  wayland?: boolean;
  missingWtype?: boolean;
  x11?: boolean;
  atspi?: boolean;
  sessions: { id: string; label?: string }[];
}

export const ComputerSettings: React.FC = () => {
  const { t } = useI18n();
  const [status, setStatus] = React.useState<ComputerStatus>();
  const [pending, setPending] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const revision = React.useRef(0);
  const run = React.useCallback(async (action = 'status', args: Record<string, unknown> = {}) => {
    const current = ++revision.current;
    setPending(true);
    try {
      const next = await invokeDesktop<ComputerStatus | true>('computer_use', { action, ...args });
      if (!next) throw new Error('Desktop unavailable');
      if (revision.current === current) {
        if (next !== true) setStatus(next);
        setFailed(false);
      }
    } catch {
      if (revision.current === current) setFailed(true);
    } finally {
      if (revision.current === current) setPending(false);
    }
  }, []);
  React.useEffect(() => {
    void run();
    const refresh = () => { void run(); };
    const updateSessions = (event: Event) => {
      if (!(event instanceof CustomEvent) || !Array.isArray(event.detail)) return;
      setStatus((current) => current && { ...current, sessions: event.detail });
    };
    window.addEventListener('focus', refresh);
    window.addEventListener('ling:computer-permissions', refresh);
    window.addEventListener('ling:computer-sessions', updateSessions);
    return () => {
      window.removeEventListener('focus', refresh);
      window.removeEventListener('ling:computer-permissions', refresh);
      window.removeEventListener('ling:computer-sessions', updateSessions);
    };
  }, [run]);
  return (
    <SettingsSection title={t('settings.computer.title')} contentClassName="space-y-4">
      <SettingsCheckboxRow
        settingsItem="general.computer"
        label={t('settings.computer.title')}
        description={t('settings.computer.description')}
        checked={status?.enabled === true}
        disabled={!status || pending}
        onChange={(enabled) => { void run('enable', { enabled }); }}
      />
      {failed || (status?.enabled && !status.ready) ? (
        <SettingsFieldRow label={t('common.unavailable')}>
          <Button size="xs" variant="outline" disabled={pending} onClick={() => void run()}>{t('settings.computer.refresh')}</Button>
        </SettingsFieldRow>
      ) : null}
      {status?.enabled && status.ready && status.platform === 'darwin' && (
        <>
          {(['accessibility', 'screen'] as const).map((kind) => (
            <SettingsFieldRow
              key={kind}
              label={kind === 'accessibility' ? status.accessibilityLabel ?? t('settings.computer.accessibility') : t('settings.computer.screen')}
              description={status.permissionApps?.[kind]}
            >
              {status[kind] ? (
                <span role="status" className="inline-flex items-center gap-1 typography-meta text-[var(--status-success-text)]">
                  <Icon name="checkbox-circle" className="size-4" />
                  {t('settings.computer.granted')}
                </span>
              ) : (
                <Button size="xs" variant="outline" disabled={pending} onClick={() => void run('permission', { kind })}>
                  {t('settings.computer.grant')}
                </Button>
              )}
            </SettingsFieldRow>
          ))}
        </>
      )}
      {status?.enabled && status.ready && status.platform === 'linux' && (
        <SettingsFieldRow description={status.missingWtype ? 'wtype · ' + t('common.unavailable') : undefined} label={[status.wayland && 'Wayland', status.x11 && 'X11', status.atspi && 'AT-SPI'].filter(Boolean).join(' · ') || t('common.unavailable')}>
          <Button size="xs" variant="outline" disabled={pending} onClick={() => void run()}>{t('settings.computer.refresh')}</Button>
        </SettingsFieldRow>
      )}
      {status?.sessions.map(({ id, label }) => (
        <SettingsFieldRow key={id} label={label || t('settings.computer.title')} description={id.slice(-5)}>
          <Button size="xs" variant="ghost" disabled={pending || !label} onClick={() => void run('show', { id })}>{t('settings.computer.preview')}</Button>
          <Button size="xs" variant="outline" disabled={pending} onClick={() => void run('stop', { id })}>{t('settings.computer.stop')}</Button>
        </SettingsFieldRow>
      ))}
    </SettingsSection>
  );
};
