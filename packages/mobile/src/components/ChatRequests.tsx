import { useRouter } from 'expo-router';
import { chatTarget, chatFilePath } from '@/lib/chatLinks';
import { WorkspaceFileView } from './WorkspaceFileView';
import { useState } from 'react';
import { Alert, Linking, Text, View } from 'react-native';
import type {
  HostForm,
  HostPermission,
  HostSnapshot,
  HostSession,
  NativeHost,
  FormAnswer,
} from '../../../ui/src/lib/opencode/native-host';
import {
  buildFormAnswer,
  initialFormValues,
  missingRequiredKeys,
  valueOf,
  visibleFields,
} from '../../../ui/src/components/chat/formCardState';
import { useI18n } from '@/lib/i18n';
import { usePalette } from '@/lib/theme';
import { ActionButton, Card, Caption, Field, Row, Sheet, Toggle } from './Controls';

export type Run = (work: (item: HostSession, signal: AbortSignal) => Promise<void>) => Promise<void>;

export function useOpenLink() {
  const { t } = useI18n();
  const router = useRouter();
  return (href: string, onOpened?: () => void) => {
    const target = href.startsWith('ling://') ? chatTarget(href) : undefined;
    if (target) {
      Alert.alert(t('sessions'), href, [
        { text: t('cancel'), style: 'cancel' },
        {
          text: t('confirm'),
          onPress: () => {
            router.setParams(target);
            onOpened?.();
          },
        },
      ]);
      return;
    }
    let url: URL;
    try {
      url = new URL(href);
      if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw new Error();
    } catch {
      Alert.alert(t('actionFailed'));
      return;
    }
    Alert.alert(url.host, url.href, [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('confirm'),
        onPress: () =>
          void Linking.openURL(url.href).then(
            () => onOpened?.(),
            () => Alert.alert(t('actionFailed'))
          ),
      },
    ]);
  };
}

function Question({
  form,
  disabled,
  reply,
}: {
  form: HostForm;
  disabled: boolean;
  reply: (answer?: FormAnswer, reason?: string) => void;
}) {
  const { t } = useI18n();
  const openLink = useOpenLink();
  const [values, setValues] = useState(() => initialFormValues(form.fields, { acknowledgeExternal: true }));
  const [reason, setReason] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const fields = visibleFields(form.fields, values);
  const invalid = fields.some((field) => {
    const v = valueOf(values, field.key);
    if (field.type === 'integer' || field.type === 'number') {
      if (v.number === null) return !!v.text.trim();
      return (
        (field.type === 'integer' && !Number.isInteger(v.number)) ||
        (typeof field.minimum === 'number' && v.number < field.minimum) ||
        (typeof field.maximum === 'number' && v.number > field.maximum)
      );
    }
    if (field.type === 'multiselect') {
      const count = v.selected.length + Number(v.custom && !!v.text.trim());
      return (count > 0 && count < (field.minItems ?? 0)) || count > (field.maxItems ?? Infinity);
    }
    return field.type === 'string' && !!v.text.trim() && v.text.trim().length < (field.minLength ?? 0);
  });
  return (
    <>
      {form.metadata?.kind === 'websearch.provider' && (
        <Caption>{t(fields[0]?.key === 'provider' ? 'providerConsent' : 'webConsent')}</Caption>
      )}
      {fields.map((field) => {
        const v = valueOf(values, field.key);
        const change = (patch: Partial<typeof v>) =>
          setValues((prev) => ({ ...prev, [field.key]: { ...valueOf(prev, field.key), ...patch } }));
        const label = field.title || field.key;
        if (field.type === 'external')
          return <Row key={field.key} label={label} detail={field.url} link onPress={() => openLink(field.url)} />;
        const choices = field.type === 'string' || field.type === 'multiselect' ? field.options : undefined;
        return (
          <Card key={field.key}>
            <View style={{ padding: 12, gap: 6 }}>
              {field.description && <Caption>{field.description}</Caption>}
              {field.type === 'boolean' ? (
                <Toggle label={label} value={v.boolean} onChange={(boolean) => change({ boolean })} />
              ) : (
                <>
                  {!!choices?.length && (
                    <>
                      <Caption>{label}</Caption>
                      {choices.map((option) => (
                        <Row
                          key={option.value}
                          label={option.label}
                          detail={option.description}
                          checked={v.selected.includes(option.value)}
                          onPress={() => {
                            const selected = v.selected.filter((value) => value !== option.value);
                            if (selected.length === v.selected.length) selected.push(option.value);
                            change(
                              field.type === 'multiselect'
                                ? { selected }
                                : { selected: selected.slice(-1), custom: false, text: '' }
                            );
                          }}
                        />
                      ))}
                      {'custom' in field && field.custom && (
                        <Toggle
                          label={t('custom')}
                          value={v.custom}
                          onChange={(custom) => change(field.type === 'string' ? { custom, selected: [] } : { custom })}
                        />
                      )}
                    </>
                  )}
                  {(!choices?.length || v.custom) && (
                    <Field
                      label={label + (field.required ? ' *' : '')}
                      value={v.text || String(v.number ?? '')}
                      multiline={field.type === 'string'}
                      placeholder={field.type === 'string' ? field.placeholder : undefined}
                      maxLength={field.type === 'string' ? field.maxLength ?? 100000 : 1000}
                      onChange={(text) =>
                        change({ text, number: text.trim() && Number.isFinite(Number(text)) ? Number(text) : null })
                      }
                    />
                  )}
                </>
              )}
            </View>
          </Card>
        );
      })}
      <ActionButton
        icon="check"
        label={t('submitAnswer')}
        disabled={disabled || invalid || missingRequiredKeys(form.fields, values).length > 0}
        onPress={() => reply(buildFormAnswer(form.fields, values))}
      />
      {rejecting && <Field label={t('denyReason')} value={reason} onChange={setReason} multiline />}
      <Row
        label={t('deny')}
        disabled={disabled}
        onPress={() => (rejecting ? reply(undefined, reason) : setRejecting(true))}
      />
    </>
  );
}

function Permission({
  api,
  directory,
  session,
  request,
  disabled,
  decide,
}: {
  api: NativeHost;
  directory: string;
  session: HostSession;
  request: HostPermission;
  disabled: boolean;
  decide: (choice: 'once' | 'always' | 'reject', reason?: string) => void;
}) {
  const { t } = useI18n();
  const c = usePalette();
  const [reason, setReason] = useState('');
  const [preview, showFile] = useState<string>();
  return (
    <>
      {request.message && (
        <Text selectable style={{ color: c.ink }}>
          {request.message}
        </Text>
      )}
      <Text selectable style={{ color: c.ink }}>
        {request.resources.join('\n')}
      </Text>
      {request.resources.map((resource, index) => {
        const path = chatFilePath(directory, resource);
        if (!path || /[*?]/.test(resource) || !/read|edit|write|patch/.test(request.action)) return null;
        return (
          <View key={index}>
            <Row
              icon="file"
              label={path}
              value={t(preview === path ? 'hide' : 'preview')}
              onPress={() => showFile(preview === path ? undefined : path)}
            />
            {preview === path &&
              <WorkspaceFileView api={api} session={session} path={path} close={()=>showFile(undefined)} readOnly/>}
          </View>
        );
      })}
      <ActionButton label={t('allow')} icon="check" disabled={disabled} onPress={() => decide('once')} />
      {!!request.save?.length && (
        <Row
          label={t('alwaysAllow')}
          detail={request.save.join('\n')}
          disabled={disabled}
          onPress={() =>
            Alert.alert(t('alwaysAllow'), request.save?.join('\n'), [
              { text: t('cancel'), style: 'cancel' },
              { text: t('confirm'), onPress: () => decide('always') },
            ])
          }
        />
      )}
      <Field label={t('denyReason')} value={reason} onChange={setReason} multiline />
      <Row label={t('deny')} icon="close" disabled={disabled} onPress={() => decide('reject', reason)} />
    </>
  );
}

export function ChatRequests({
  data,
  api,
  run,
  disabled,
  failed,
}: {
  data: HostSnapshot;
  api: NativeHost;
  run: Run;
  disabled: boolean;
  failed: boolean;
}) {
  const { t } = useI18n();
  const [id, show] = useState<string>();
  const requests = [...data.requests, ...data.forms];
  const request = requests.find((r) => r.id === id);
  const title = (r: HostForm | HostPermission) => ('action' in r ? r.action : r.title);
  if (!requests.length) return null;
  return (
    <>
      <Row
        icon="pending"
        label={t('pending') + ' · ' + requests.length}
        value={title(requests[0])}
        onPress={() => show(requests.length === 1 ? requests[0].id : '')}
        link
      />
      {id !== undefined && (
        <Sheet title={request ? title(request) : t('pending')} close={() => show(undefined)}>
          {failed && <Caption>{t('actionFailed')}</Caption>}
          {!request ? (
            requests.map((r) => <Row key={r.id} label={title(r)} onPress={() => show(r.id)} link />)
          ) : 'action' in request ? (
            <Permission
              directory={data.current.directory}
              session={data.current}
              api={api}
              key={request.id}
              request={request}
              disabled={disabled}
              decide={(choice, reason) =>
                void run(async (item, signal) => {
                  await api.decide(item, request, choice, signal, reason);
                  show(undefined);
                })
              }
            />
          ) : (
            <Question
              key={request.id}
              form={request}
              disabled={disabled}
              reply={(answer, reason) =>
                void run(async (item, signal) => {
                  await api.answer(item, request, answer, signal, reason);
                  show(undefined);
                })
              }
            />
          )}
        </Sheet>
      )}
    </>
  );
}
