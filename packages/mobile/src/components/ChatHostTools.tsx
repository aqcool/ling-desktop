import { useEffect, useRef, useState } from 'react';
import { Alert, AppState, Text, TextInput, View } from 'react-native';
import { toolSecret, type SecretFields, type SecretAnswer } from '../../../ui/src/lib/opencode/native-host';
import { useI18n } from '@/lib/i18n';
import { usePalette } from '@/lib/theme';
import type { ReplyContext } from './ReplyCard';
import { Card, Row, Caption, ActionButton } from './Controls';
import { Load } from './LivePanels';

type Secret = NonNullable<ReturnType<typeof toolSecret>>;
export function SecretCard({ ctx, secret }: { ctx: ReplyContext; secret: Secret }) {
  const [revision, reload] = useState(0);
  const [sent, finish] = useState(false);
  const { t } = useI18n();
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') reload((n) => n + 1);
    });
    return () => sub.remove();
  }, []);
  if (sent) return <Caption>{t('sent')}</Caption>;
  const input = (fields?: SecretFields) => (
    <SecretInput
      key={revision}
      ctx={ctx}
      secret={secret}
      fields={fields}
      reload={() => reload((n) => n + 1)}
      finish={() => finish(true)}
    />
  );
  return (
    <Card>
      {secret.kind === 'request' ? (
        input()
      ) : (
        <Load key={revision} read={(signal) => ctx.api.secretFields(ctx.item, secret.callId, signal)}>
          {input}
        </Load>
      )}
    </Card>
  );
}

function SecretInput({
  ctx,
  secret,
  fields,
  finish,
  reload,
}: {
  ctx: ReplyContext;
  secret: Secret;
  fields?: SecretFields;
  finish: () => void;
  reload: () => void;
}) {
  const { t } = useI18n();
  const c = usePalette();
  const values = useRef(new Map<string, string>());
  const [keep, change] = useState<Record<string, 'once' | 'chat' | 'project' | 'global'>>({});
  const { callId } = secret;
  const choices =
    secret.kind === 'run'
      ? secret.run.fields.filter((field) => fields?.fields.includes(field.env) && !fields.saved.includes(field.env))
      : secret.kind === 'request'
      ? [{ env: 'value', ...secret.request }]
      : [];
  const decline = () => submit({ declined: true });
  function submit(answer: SecretAnswer) {
    void ctx.run(async (item, signal) => {
      try {
        await ctx.api.answerSecret(item, callId, answer, signal);
        if (!signal.aborted) finish();
      } finally {
        values.current.clear();
        if (!signal.aborted) reload();
      }
    });
  }
  const accept = () => {
    if (choices.some((f) => !values.current.get(f.env)?.trim())) {
      Alert.alert(t('actionFailed'));
      return;
    }
    if (secret.kind === 'request') return submit({ value: values.current.get('value') ?? '' });
    const selected = (choice: string) => choices.filter((f) => keep[f.env] === choice).map((f) => f.env);
    submit({
      values: Object.fromEntries(values.current),
      remember: selected('chat'),
      save: selected('project'),
      saveGlobally: selected('global'),
      saved: fields?.saved ?? [],
    });
  };
  const label = secret.kind === 'forget' ? t('secretDelete') : t(secret.kind === 'run' ? 'run' : 'send');
  return (
    <View style={{ padding: 14, gap: 10 }}>
      <Text selectable style={{ color: c.ink, fontWeight: '600' }}>
        {secret.kind === 'forget'
          ? t('secretTitle')
          : secret.kind === 'request'
          ? secret.request.reason
          : secret.run.reason + '\n' + secret.run.command}
      </Text>
      {secret.kind !== 'forget' && <Caption>{t(secret.kind === 'request' ? 'secretPrivacy' : 'secretUse')}</Caption>}
      {fields?.saved.map((env) => (
        <Row
          key={env}
          label={env}
          value={secret.kind === 'forget' ? t('delete') : t('secretForget')}
          disabled={ctx.disabled || secret.kind === 'forget'}
          onPress={() =>
            Alert.alert(t('secretForget'), env, [
              { text: t('cancel'), style: 'cancel' },
              {
                text: t('confirm'),
                style: 'destructive',
                onPress: () =>
                  void ctx.run(async (item, signal) => {
                    await ctx.api.forgetSecret(item, callId, env, signal);
                    reload();
                  }),
              },
            ])
          }
        />
      ))}
      {choices.map((field) => (
        <View key={field.env} style={{ gap: 6 }}>
          <Caption>{field.label}</Caption>
          <TextInput
            secureTextEntry
            autoComplete="off"
            autoCorrect={false}
            autoCapitalize="none"
            accessibilityLabel={field.label}
            placeholder={field.placeholder}
            placeholderTextColor={c.muted}
            style={{ padding: 12, borderRadius: 12, color: c.ink, backgroundColor: c.secondary }}
            onChangeText={(v) => values.current.set(field.env, v)}
          />
          {fields &&
            (['once', 'chat', 'project', 'global'] as const).map((choice) => {
              if ((choice === 'global' && !fields.canSaveGlobally) || (choice === 'project' && !fields.canSave))
                return null;
              return (
                <Row
                  key={choice}
                  label={t(
                    choice === 'once'
                      ? 'secretOnce'
                      : choice === 'chat'
                      ? 'secretKeep'
                      : choice === 'project'
                      ? 'secretSave'
                      : 'secretGlobal'
                  )}
                  checked={(keep[field.env] ?? 'once') === choice}
                  onPress={() => change({ ...keep, [field.env]: choice })}
                />
              );
            })}
        </View>
      ))}
      {Object.values(keep).some((k) => k === 'project' || k === 'global') && <Caption>{t('storedWarning')}</Caption>}
      <ActionButton
        label={label}
        icon="check"
        disabled={ctx.disabled || (secret.kind !== 'request' && !choices.length && !fields?.saved.length)}
        onPress={() =>
          Alert.alert(label, secret.kind === 'run' ? secret.run.command : fields?.saved.join(', '), [
            { text: t('cancel'), style: 'cancel' },
            { text: t('confirm'), onPress: accept },
          ])
        }
      />
      <Row label={t('deny')} disabled={ctx.disabled} onPress={decline} />
    </View>
  );
}
export function SharedPage({ ctx, callId }: { ctx: ReplyContext; callId: string }) {
  const { t } = useI18n();
  const [revision, reload] = useState(0);
  return (
    <Card>
      <Load key={revision} read={(signal) => ctx.api.sharePage(ctx.item, callId, signal)}>
        {(group) => (
          <>
            <Caption>{group.title}</Caption>
            {group.summary && <Caption>{group.summary}</Caption>}
            {group.recipients.map((recipient) => (
              <View key={recipient.recipientId} style={{ padding: 12 }}>
                <Caption>
                  {recipient.label} · {recipient.status} · {recipient.opens?.length}
                </Caption>
                {!!(recipient.answerSummary || recipient.error) && (
                  <Caption>{recipient.answerSummary || recipient.error}</Caption>
                )}
                {(recipient.status === 'answered' ? ['dismiss' as const] : ['cancel' as const, 'resend' as const]).map(
                  (action) => {
                    const label = t(action === 'cancel' ? 'withdraw' : action === 'resend' ? 'again' : 'hide');
                    return (
                      <Row
                        key={action}
                        label={label}
                        disabled={ctx.disabled}
                        onPress={() =>
                          Alert.alert(label, recipient.label, [
                            { text: t('cancel'), style: 'cancel' },
                            {
                              text: t('confirm'),
                              onPress: () =>
                                void ctx.run(async (item, signal) => {
                                  await ctx.api.shareRecipient(item, callId, recipient.recipientId, action, signal);
                                  reload((n) => n + 1);
                                }),
                            },
                          ])
                        }
                      />
                    );
                  }
                )}
              </View>
            ))}
          </>
        )}
      </Load>
      <Row icon="reconnect" label={t('refresh')} onPress={() => reload((n) => n + 1)} />
    </Card>
  );
}
