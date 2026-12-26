import React from 'react';
import { SettingsFieldRow, SettingsStackedField } from '@/components/sections/shared/SettingsSection';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useI18n } from '@/lib/i18n';
import { reportSettingsSaveState } from '@/lib/persistence';
import { loadProjectAI, saveProjectAI, type ProjectAI } from '@/lib/settings/projectAI';

const options = [
  { key: 'language', size: 80 },
  { key: 'manager', size: 80 },
  { key: 'dev', size: 500 },
] as const;

export function ProjectAIFields({ storageKey }: { storageKey: string }) {
  const { t } = useI18n();
  const [values, setValues] = React.useState(() => loadProjectAI(storageKey));
  const update = (key: keyof ProjectAI, value: string) => {
    const next = { ...values, [key]: value };
    setValues(next);
    try {
      saveProjectAI(storageKey, next);
      reportSettingsSaveState('saved');
    } catch {
      reportSettingsSaveState('error');
    }
  };
  return <>
    {options.map(({ key, size }) => (
      <SettingsFieldRow key={key} settingsItem={`projects.ai-${key}`} label={t(`settings.projects.ai.${key}`)}
        info={key === 'dev' ? t('settings.projects.ai.hint') : undefined}>
        <Input className="h-8 max-w-[24rem] rounded-md px-3" dir={key === 'language' ? 'auto' : 'ltr'}
          aria-label={t(`settings.projects.ai.${key}`)} maxLength={size} value={values[key]}
          onChange={event => update(key, event.currentTarget.value)} />
      </SettingsFieldRow>
    ))}
    <SettingsStackedField settingsItem="projects.ai-instructions" label={t('settings.projects.ai.instructions')} info={t('settings.projects.ai.hint')}>
      <Textarea rows={3} dir="auto" value={values.instructions} aria-label={t('settings.projects.ai.instructions')}
        maxLength={4000} onChange={event => update('instructions', event.currentTarget.value)} />
    </SettingsStackedField>
  </>;
}
