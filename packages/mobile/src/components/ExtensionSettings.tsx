import { Fragment, useState } from 'react';
import { GUEST_SETTING_VALUE_MAX, type GuestSettingField, type GuestSettingsSection } from '@ling/sdk';
import type { Connection } from '@/lib/hosts';
import { useI18n } from '@/lib/i18n';
import { ActionButton, Caption, Field, Row, Sheet, Toggle } from './Controls';
import { Load } from './LivePanels';
import { useChange } from './useChange';

type Settings = Connection['settings'];
type Snapshot = Awaited<ReturnType<Settings['readExtensionSettings']>>;

function SettingField({
  field,
  data,
  busy,
  save,
}: {
  field: GuestSettingField;
  data: Snapshot;
  busy: boolean;
  save: (value: string, onSaved?: () => void) => void;
}) {
  const { t } = useI18n();
  const [draft, edit] = useState<string>();
  const value = data.settings[field.id];
  if (field.type === 'boolean')
    return (
      <>
        <Toggle label={field.label} value={value === 'true'} disabled={busy} onChange={(next) => save(String(next))} />
        {field.description && <Caption>{field.description}</Caption>}
      </>
    );
  if (field.type === 'select')
    return (
      <>
        <Caption>{field.label}</Caption>
        {field.description && <Caption>{field.description}</Caption>}
        {field.options.map((option) => (
          <Row
            key={option.value}
            label={option.label}
            checked={value === option.value}
            disabled={busy}
            onPress={() => save(option.value)}
          />
        ))}
      </>
    );
  const secret = field.secret === true;
  const text = draft ?? (secret ? '' : value ?? '');
  return (
    <>
      <Field
        label={field.label}
        value={text}
        onChange={edit}
        secureTextEntry={secret}
        editable={!busy}
        maxLength={GUEST_SETTING_VALUE_MAX}
        placeholder={
          secret ? t(data.secretsSet.includes(field.id) ? 'pluginSecretSet' : 'pluginSecretPlaceholder') : undefined
        }
      />
      {field.description && <Caption>{field.description}</Caption>}
      {draft !== undefined && (
        <ActionButton
          icon="check"
          label={t('save')}
          disabled={busy || (secret && !text)}
          onPress={() => {
            if (secret) edit(undefined);
            save(text, () => edit(undefined));
          }}
        />
      )}
    </>
  );
}

export function ExtensionSettings({
  settings,
  extension,
  disabled,
}: {
  settings: Settings;
  extension: { id: string; name: string; settings: GuestSettingsSection[] };
  disabled: boolean;
}) {
  const { t } = useI18n();
  const [open, show] = useState(false);
  return (
    <>
      <Row label={t('settings')} disabled={disabled} link onPress={() => show(true)} />
      {open && (
        <Sheet title={extension.name + ' · ' + t('settings')} close={() => show(false)}>
          <Load read={(signal) => settings.readExtensionSettings(extension.id, signal)}>
            {(data) => <SettingsForm settings={settings} extension={extension} initial={data} />}
          </Load>
        </Sheet>
      )}
    </>
  );
}

function SettingsForm({
  settings,
  extension,
  initial,
}: {
  settings: Settings;
  extension: { id: string; settings: GuestSettingsSection[] };
  initial: Snapshot;
}) {
  const [data, setData] = useState(initial);
  const change = useChange();
  return (
    <>
      {change.error}
      {extension.settings.map((section) => (
        <Fragment key={section.fields[0]?.id}>
          <Caption>{section.title}</Caption>
          {section.fields.map((field) => (
            <SettingField
              key={field.id}
              field={field}
              data={data}
              busy={change.busy}
              save={(value, onSaved) =>
                void change.run(
                  async (signal) => {
                    const next = await settings.writeExtensionSetting(
                      extension.id,
                      { id: field.id, value, secret: field.type === 'text' && field.secret === true },
                      signal
                    );
                    if (!signal.aborted) setData(next);
                  },
                  () => onSaved?.()
                )
              }
            />
          ))}
        </Fragment>
      ))}
    </>
  );
}
