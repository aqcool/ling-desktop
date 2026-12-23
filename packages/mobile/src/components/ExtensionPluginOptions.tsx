import { useState } from 'react';
import type { GuestOpenCodePluginOptionsUpdate, OpenCodePluginOptionField } from '@ling/sdk';
import type { Connection } from '@/lib/hosts';
import { useI18n } from '@/lib/i18n';
import { ActionButton, Caption, Field, Row, Sheet, Toggle } from './Controls';
import { useChange } from './ConfigEditor';
import { Load } from './LivePanels';

type Settings = Connection['settings'];
type Snapshot = Awaited<ReturnType<Settings['readExtensionPluginOptions']>>;
type Plugin = { id: string; name: string; opencodePluginOptions?: OpenCodePluginOptionField[] };

function OptionField({
  field,
  data,
  disabled,
  draft,
  change,
  save,
}: {
  field: OpenCodePluginOptionField;
  data: Snapshot;
  disabled: boolean;
  draft: string | undefined;
  change: (value: string | undefined) => void;
  save: (update: GuestOpenCodePluginOptionsUpdate) => void;
}) {
  const { t } = useI18n();
  const current = data.options[field.id];
  const submit = (value: string | number | boolean) => {
    change(undefined);
    save({ options: { [field.id]: value } });
  };
  const secret = field.secret === true;
  const hasSecret = data.secretsSet.includes(field.id);
  const readableStorage = data.secretStorage === 'system' || data.secretStorage === 'mounted';
  if (field.type === 'boolean') {
    return <>
      <Toggle label={field.label} value={current === true} disabled={disabled} onChange={submit} />
      {field.description && <Caption>{field.description}</Caption>}
    </>;
  }
  if (field.type === 'select') {
    return <>
      <Caption>{field.label}</Caption>
      {field.description && <Caption>{field.description}</Caption>}
      {field.choices?.map((choice) => (
        <Row key={choice.value} label={choice.label} checked={choice.value === current} disabled={disabled}
          onPress={() => submit(choice.value)} />
      ))}
    </>;
  }
  const value = draft ?? (secret || current === undefined ? '' : String(current));
  const validNumber = field.type !== 'number' || (
    value.trim() !== '' && Number.isFinite(Number(value)) &&
    (field.min === undefined || Number(value) >= field.min) &&
    (field.max === undefined || Number(value) <= field.max)
  );
  const locked = disabled || (secret && !readableStorage);
  return <>
    {field.description && <Caption>{field.description}</Caption>}
    {secret && data.unreadableSecrets?.includes(field.id) && <Caption>{t('pluginSecretUnreadable')}</Caption>}
    {secret && !readableStorage && <Caption>{t('disabled')}</Caption>}
    <Field
      label={field.label}
      value={value}
      onChange={change}
      maxLength={field.type === 'number' ? 40 : 65536}
      secureTextEntry={secret}
      editable={!locked}
      placeholder={secret ? (hasSecret ? t('pluginSecretSet') : field.placeholder ?? t('pluginSecretPlaceholder')) : field.placeholder}
    />
    {draft !== undefined && (
      <ActionButton
        icon="check"
        label={t('save')}
        disabled={locked || !validNumber || (secret && value.length === 0)}
        onPress={() => submit(field.type === 'number' ? Number(value) : value)}
      />
    )}
    {secret && hasSecret && (
      <Row label={t('pluginSecretClear')} disabled={disabled} onPress={() => {
        change(undefined);
        save({ unset: [field.id] });
      }} />
    )}
  </>;
}

export function ExtensionPluginOptions({ settings, plugin, disabled }: { settings: Settings; plugin: Plugin; disabled: boolean }) {
  const { t } = useI18n();
  const [open, show] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string | undefined>>({});
  const [revision, reload] = useState(0);
  const change = useChange();
  if (!plugin.opencodePluginOptions?.length) return null;
  return <>
    <Row label={t('pluginOptionsTitle')} disabled={disabled} onPress={() => show(true)} />
    {open && (
      <Sheet title={plugin.name + ' · ' + t('pluginOptionsTitle')} close={() => {
        setDrafts({});
        show(false);
      }}>
        {change.error}
        <Load key={revision} read={(signal) => settings.readExtensionPluginOptions(plugin.id, signal)}>
          {(data) => data.delivery === 'none' || data.delivery === 'remote'
            ? <Caption>{t('disabled')}</Caption>
            : plugin.opencodePluginOptions?.map((field) => (
              <OptionField key={field.id} field={field} data={data} disabled={change.busy}
                draft={drafts[field.id]}
                change={(value) => setDrafts((previous) => ({ ...previous, [field.id]: value }))}
                save={(update) => void change.run(
                  (signal) => settings.writeExtensionPluginOptions(plugin.id, update, signal), () => reload((n) => n + 1)
                )} />
            ))
          }
        </Load>
      </Sheet>
    )}
  </>;
}
