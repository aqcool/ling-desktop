import { useState } from 'react';
import { View } from 'react-native';
import {
  answeredQuestionKey,
  digestReply,
  type LeadChoices,
  type HostSession,
} from '../../../ui/src/lib/opencode/native-host';
import type { Connection } from '@/lib/hosts';
import { useI18n } from '@/lib/i18n';
import { Card, Caption, Row, Field, Info } from './Controls';
import { Load } from './LivePanels';

export function Report({ session }: { session: HostSession }) {
  const { t } = useI18n();
  const report = session.links?.report;
  if (!report) return null;
  const state =
    report.state === 'waiting'
      ? t('leadWaiting')
      : report.state === 'done'
      ? t('done')
      : report.state === 'failed'
      ? t('leadFailed')
      : report.state === 'needs-decision'
      ? t('leadNeeds')
      : report.state;
  return (
    <Card>
      <Info label={t('reports')} value={state} />
      {!!report.summary && <Caption>{report.summary}</Caption>}
      {!!report.question && <Caption>{report.question}</Caption>}
      {!!report.waitingFor && <Caption>{report.waitingFor}</Caption>}
      {report.state === 'waiting' && !!report.minutes && !!report.at && (
        <Caption>
          {t('leadTime')
            .replace('{elapsed}', String(Math.max(0, Math.floor((Date.now() - report.at) / 60000))))
            .replace('{minutes}', String(report.minutes))}
        </Caption>
      )}
    </Card>
  );
}

export function LeadDigest({
  host,
  digest,
  disabled,
  open,
  send,
}: {
  host: Connection;
  digest: NonNullable<HostSession['digest']>;
  disabled: boolean;
  open: (id: string) => void;
  send: (reply: ReturnType<typeof digestReply>) => void;
}) {
  const { t } = useI18n();
  const [answers, setAnswers] = useState<LeadChoices['answers']>(() => new Map());
  const [suggestions, setSuggestions] = useState<LeadChoices['suggestions']>(() => new Map());
  const reply = digestReply(digest, { answers, suggestions });
  const count = reply.answers.length + reply.suggestions.length;
  return (
    <>
      {digest.news.map((n, i) => (
        <Caption key={i}>{n.text}</Caption>
      ))}
      {digest.tracks.map((track) => {
        const id = track.sessionId;
        return (
          <View key={track.id}>
            <Row
              label={track.title || track.line}
              detail={track.title ? track.line : undefined}
              disabled={disabled || !id}
              link={!!id}
              onPress={() => id && open(id)}
            />
            {id && (
              <Load key={id + ':' + digest.updatedAt} read={(signal) => host.api.lookup(id, signal)}>
                {(source) => <Report session={source} />}
              </Load>
            )}
          </View>
        );
      })}
      {digest.questions.map((q) => {
        const key = answeredQuestionKey(q);
        const entry = answers.get(key);
        const source = q.sessionId;
        const title = digest.tracks.find((item) => item.sessionId === source)?.title;
        const recommended = q.options.find((o) => o.label === q.recommended);
        const options = recommended ? [recommended, ...q.options.filter((o) => o !== recommended)] : q.options;
        return (
          <Card key={key}>
            <Caption>{q.title}</Caption>
            {source && (
              <Row
                icon="chat"
                label={t('leadFrom').replace('{session}', () => title || source)}
                link
                disabled={disabled}
                onPress={() => open(source)}
              />
            )}
            {!!q.about && <Caption>{q.about}</Caption>}
            {!!q.question && q.title !== q.question && <Caption>{q.question}</Caption>}
            {options.map((option) => (
              <Row
                key={option.label}
                label={option.label}
                detail={option.effect}
                checked={entry?.pick === option.label}
                value={option === recommended ? t('leadRecommended') : undefined}
                disabled={disabled}
                onPress={() =>
                  setAnswers(
                    new Map(answers).set(key, {
                      ...entry,
                      pick: entry?.pick === option.label ? undefined : option.label,
                    })
                  )
                }
              />
            ))}
            <Field
              label={t('message')}
              value={entry?.note ?? ''}
              multiline
              maxLength={4000}
              onChange={(note) => setAnswers(new Map(answers).set(key, { ...entry, note }))}
            />
          </Card>
        );
      })}
      {digest.suggestions.map((item) => (
        <Card key={item}>
          <Caption>{item}</Caption>
          {[true, false].map((accepted) => (
            <Row
              key={String(accepted)}
              label={t(accepted ? 'allow' : 'deny')}
              disabled={disabled}
              checked={suggestions.get(item) === accepted}
              onPress={() => {
                const next = new Map(suggestions);
                if (next.get(item) === accepted) next.delete(item);
                else next.set(item, accepted);
                setSuggestions(next);
              }}
            />
          ))}
        </Card>
      ))}
      {!!count && (
        <Row label={t('submitAnswer')} value={String(count)} disabled={disabled} onPress={() => send(reply)} />
      )}
    </>
  );
}
