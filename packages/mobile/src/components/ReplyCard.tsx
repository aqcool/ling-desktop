import { GuestScope } from '@/lib/chatGuests';
import { GuestView } from './ChatGuests';
import { useContext, useMemo, useState, type ReactNode } from 'react';
import { View, Text, ScrollView } from 'react-native';
import {
  blockDecisions,
  blockFields,
  blockNode,
  blockProps,
  choiceOption,
  decisionOf,
  decisionTitles,
  parseUiBlock,
  startingValues,
  type BlockValue,
} from '../../../ui/src/components/chat/uiBlocks/catalog';
import {
  answerFieldValues,
  answerFieldNotes,
  describeUiBlockReplyAnswer,
  describeUiBlockAnswer,
  pageAnswerSummary,
} from '../../../ui/src/components/chat/uiBlocks/answer';
import type { HostSession, NativeHost, ReplyAnswer } from '../../../ui/src/lib/opencode/native-host';
import { replyProgram } from '@ling/ui/lib/opencode/native-content';
import { useI18n } from '@/lib/i18n';
import { usePalette } from '@/lib/theme';
import ChatValue from './ChatValue';
import { ChatChart } from './ChatChart';
import type { Run } from './ChatRequests';
import { Card, Row, Field, ActionButton, Caption } from './Controls';

export type ReplyContext = {
  item: HostSession;
  paired: boolean;
  pendingPages?: readonly string[];
  laterPages?: ReadonlyMap<string, import('../../../ui/src/sync/later-pages').LaterPage>;
  api: NativeHost;
  run: Run;
  messageId: string;
  answers: ReplyAnswer[];
  disabled: boolean;
};
type Props = ReplyContext & {
  source: string;
  meta?: string | null;
  page?: { callId: string; waiting: boolean; drawn: () => void };
};
export function ReplyCard(props: Props) {
  const { source, meta, page } = props;
  const callId = page?.callId;
  const { blocks } = useContext(GuestScope);
  const result = useMemo(() => {
    try {
      return callId !== undefined
        ? { parsed: parseUiBlock(source, true, false, blocks), block: callId }
        : replyProgram(source, meta, blocks);
    } catch {
      return null;
    }
  }, [source, meta, callId, blocks]);
  const c = usePalette();
  if (result?.parsed.kind !== 'ready')
    return (
      <Text selectable style={{ color: c.ink }}>
        {source}
      </Text>
    );
  return (
    <View onLayout={page?.drawn}>
      <Block key={props.messageId + result.block} {...props} root={result.parsed.root} block={result.block} />
    </View>
  );
}
function Tabs({ tabs, render }: { tabs: BlockValue[]; render: (child: BlockValue, i: number) => ReactNode }) {
  const [selected, show] = useState(0);
  return (
    <View>
      <ScrollView horizontal>
        {tabs.map((child, i) => (
          <Row
            key={i}
            label={blockProps.Tab.parse(blockNode.parse(child).props).label}
            checked={selected === i}
            onPress={() => show(i)}
          />
        ))}
      </ScrollView>
      {tabs[selected] && render(tabs[selected], selected)}
    </View>
  );
}
function Details({ title, children }: { title: string; children: ReactNode }) {
  const [open, toggle] = useState(false);
  return (
    <View>
      <Row label={title} icon={open ? 'down' : 'next'} onPress={() => toggle(!open)} />
      {open && children}
    </View>
  );
}
function Block({
  root,
  item: session,
  block,
  messageId,
  page,
  answers,
  disabled,
  run,
  api,
}: Props & { root: BlockValue; block: string }) {
  const { t } = useI18n();
  const c = usePalette();
  const { guests, blocks } = useContext(GuestScope);
  const fields = useMemo(() => blockFields(root), [root]);
  const decisions = useMemo(() => blockDecisions(root), [root]);
  const titles = useMemo(() => decisionTitles(root), [root]);
  const [values, set] = useState(() => startingValues(fields));
  const [buttons, choose] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const [notes, editNotes] = useState(new Map<string, string>());
  const [comments, editComments] = useState(new Map<string, string>());
  const [sent, mark] = useState(false);
  const prior = answers.find((record) => record.messageId === messageId && record.block === block);
  const locked = disabled || !!prior || sent || (!!page && !page.waiting);
  const complete = sent || !!prior;
  async function submit(frame?: { name: string; text: string }) {
    if (locked) return;
    const selections = frame
      ? { [frame.name]: frame.text, ...Object.fromEntries(Object.entries(buttons).filter(([k]) => k !== frame.name)) }
      : buttons;
    const picks = Object.entries(selections).map(([value, button]) => ({
      button,
      ...(value ? { value } : {}),
      ...(comments.get(value)?.trim() ? { note: comments.get(value)?.trim() ?? '' } : {}),
    }));
    const answer = {
      values: answerFieldValues(fields, values),
      notes: answerFieldNotes(fields, notes),
      picks,
      skipped: decisions.filter((key) => !Object.hasOwn(selections, key)),
    };
    let delivered = false;
    await run(async (item, signal) => {
      if (page) {
        const data = {
          ...picks[0],
          values: answer.values,
          ...(answer.notes ? { notes: answer.notes } : {}),
          ...(note.trim() ? { note: note.trim() } : {}),
        };
        const summary = pageAnswerSummary(describeUiBlockAnswer(fields, data, t('notes')));
        await api.answerPage(item, page.callId, { summary, data }, signal);
      } else
        await api.replyBlock(item, { block, messageId, answer }, describeUiBlockReplyAnswer(fields, answer), signal);
      if (!signal.aborted) {
        delivered = true;
        mark(true);
      }
    });
    if (frame && !delivered) throw new Error('Delivery failed');
  }
  const draw = (element: BlockValue, index: number, title = ''): ReactNode => {
    const node = blockNode.safeParse(element);
    if (!node.success) return null;
    const { typeName, props } = node.data;
    const text = (content: string) => (
      <Text key={index} selectable style={{ color: c.ink, fontSize: 16, lineHeight: 23 }}>
        {content}
      </Text>
    );
    const group = (children: BlockValue[], heading?: string) => (
      <View key={index} style={{ gap: 6 }}>
        {!!heading && <Text style={{ fontWeight: '700', color: c.ink }}>{heading}</Text>}
        {children.map((child, i) => draw(child, i, typeName === 'Card' ? heading : title))}
      </View>
    );
    const extension = blocks.get(typeName);
    if (extension) {
      const guest = guests.find((g) => g.id === extension.guestId);
      if (!guest) return null;
      const args = Object.fromEntries(
        extension.args.flatMap((k) => {
          const v = props[k];
          return v === undefined ? [] : [[k, extension.jsonArgs?.includes(k) ? JSON.stringify(v) : String(v)]];
        })
      );
      return (
        <GuestView
          key={index}
          api={api}
          session={session}
          guest={guest}
          entry={extension.entry}
          block={{
            name: typeName,
            args,
            answered: prior?.answer.picks.find((p) => p.value === typeName)?.button ?? null,
          }}
          answer={!locked && extension.answers ? (text) => submit({ name: typeName, text }) : undefined}
        />
      );
    }
    switch (typeName) {
      case 'Stack':
      case 'Row':
        return group(blockProps.Stack.parse(props).children);
      case 'Tabs':
        return (
          <Tabs key={index} tabs={blockProps.Tabs.parse(props).tabs} render={(child, i) => draw(child, i, title)} />
        );
      case 'Tab': {
        const data = blockProps.Tab.parse(props);
        return group(data.children);
      }
      case 'Details': {
        const data = blockProps.Details.parse(props);
        return (
          <Details key={index} title={data.title}>
            {group(data.children)}
          </Details>
        );
      }
      case 'Card': {
        const data = blockProps.Card.parse(props);
        return group(data.children, data.title);
      }
      case 'Text':
        return text(blockProps.Text.parse(props).markdown);
      case 'Badge':
        return text(blockProps.Badge.parse(props).label);
      case 'Callout': {
        const data = blockProps.Callout.parse(props);
        return text([data.title, data.markdown].filter(Boolean).join('\n'));
      }
      case 'Steps':
        return text(
          blockProps.Steps.parse(props)
            .items.map((s) => [s.status, s.title, s.markdown, s.duration].filter(Boolean).join(' · '))
            .join('\n')
        );
      case 'Stat':
      case 'Progress':
        return text([props.label, props.value, props.unit, props.delta].filter((v) => v !== undefined).join('  '));
      case 'KeyValue':
        return text(
          blockProps.KeyValue.parse(props)
            .items.map((i) => i.label + '  ' + i.value)
            .join('\n')
        );
      case 'Table': {
        const data = blockProps.Table.parse(props);
        return (
          <ScrollView key={index} horizontal>
            {text([data.columns, ...data.rows].map((row) => row.join('  |  ')).join('\n'))}
          </ScrollView>
        );
      }
      case 'BarChart':
      case 'LineChart':
      case 'Heatmap': {
        const data = blockProps[typeName].parse(props);
        const series = data.series.map((s) => blockProps.Series.parse(blockNode.parse(s).props));
        return <ChatChart key={index} labels={data.labels} kind={typeName} unit={data.unit} series={series} />;
      }
      case 'Waterfall': {
        const data = blockProps.Waterfall.parse(props);
        const values = [data.start];
        for (const change of data.changes) values.push(values[values.length - 1] + change.delta);
        return (
          <ChatChart
            key={index}
            kind={typeName}
            unit={data.unit}
            labels={[data.startLabel, ...data.changes.map((change) => change.label), data.endLabel]}
            starts={[0, ...values.slice(0, -1), 0]}
            series={[{ name: '', values: [...values, values[values.length - 1]] }]}
          />
        );
      }
      case 'Gantt': {
        const data = blockProps.Gantt.parse(props);
        return (
          <ChatChart
            key={index}
            kind={typeName}
            unit={data.unit}
            labels={data.tasks.map((task) => task.label)}
            starts={data.tasks.map((task) => task.start)}
            series={[{ name: '', values: data.tasks.map((task) => task.end) }]}
          />
        );
      }
      case 'Choice': {
        const data = blockProps.Choice.parse(props);
        const value = values[data.name];
        const selected = Array.isArray(value) ? value : [value];
        return (
          <View key={index}>
            <Caption>{data.label || data.name}</Caption>
            {data.options.map((option, i) => {
              const { label, description } = choiceOption.parse(option);
              const hit = selected.includes(label);
              return (
                <Row
                  key={i}
                  label={label}
                  detail={description}
                  checked={hit}
                  disabled={locked}
                  onPress={() =>
                    set({
                      ...values,
                      [data.name]: data.multiple
                        ? hit
                          ? selected.filter((key) => key !== label)
                          : [...selected.filter(Boolean), label]
                        : label,
                    })
                  }
                />
              );
            })}
          </View>
        );
      }
      case 'Slider':
      case 'DateInput': {
        const data = blockProps[typeName].parse(props);
        const value = String(values[data.name] ?? '');
        const label = data.label || data.name;
        if (locked) return text(label + ' ' + value);
        return (
          <ChatValue
            key={index}
            label={label}
            value={value}
            dark={c.bg === '#000000'}
            control={
              'min' in data
                ? { type: 'range', min: data.min, max: data.max, step: data.step ?? 1, unit: data.unit }
                : { type: data.time ? 'datetime-local' : 'date' }
            }
            dom={{
              useExpoDOMWebView: false,
              matchContents: true,
              scrollEnabled: false,
              allowFileAccess: false,
              style: { flex: 0 },
            }}
            change={async (v) => set((old) => ({ ...old, [data.name]: v }))}
          />
        );
      }
      case 'Input': {
        const data = blockProps[typeName].parse(props);
        const label = data.label || data.name;
        const value = String(values[data.name] ?? '');
        return locked ? (
          text(label + ' ' + value)
        ) : (
          <Field
            key={index}
            label={label}
            value={value}
            maxLength={100000}
            multiline={'multiline' in data && data.multiline}
            placeholder={'placeholder' in data ? data.placeholder : undefined}
            onChange={(v) => set({ ...values, [data.name]: v })}
          />
        );
      }
      case 'Button': {
        const { label, value } = blockProps.Button.parse(props);
        const decision = decisionOf(titles, title, value);
        return (
          <Row
            key={index}
            label={label}
            disabled={locked}
            checked={buttons[decision] === label}
            onPress={() => choose({ ...(page ? {} : buttons), [decision]: label })}
          />
        );
      }
    }
    return null;
  };
  let content: ReactNode;
  try {
    content = draw(root, 0);
  } catch {
    return <Caption>{t('loadFailed')}</Caption>;
  }
  return (
    <Card>
      <View style={{ padding: 14, gap: 8 }}>
        {complete ? <Caption>{t('sent')}</Caption> : content}
        {!complete && (page ? page.waiting : fields.length + decisions.length > 0) && (
          <>
            {!locked && !!fields.length && (
              <Details title={t('commentOn')}>
                {fields.map((field) => (
                  <Field
                    key={field.name}
                    label={field.label || field.name}
                    multiline
                    value={notes.get(field.name) ?? ''}
                    onChange={(v) => editNotes((old) => new Map(old).set(field.name, v))}
                  />
                ))}
              </Details>
            )}
            {!page &&
              Object.entries(buttons).map(([key, label]) => (
                <Field
                  key={key}
                  label={label}
                  placeholder={t('commentOn')}
                  value={comments.get(key) ?? ''}
                  onChange={(v) => editComments((old) => new Map(old).set(key, v))}
                />
              ))}
            {page && <Field label={t('notes')} value={note} onChange={setNote} multiline />}
            <ActionButton
              icon="send"
              label={t('submitAnswer')}
              disabled={
                locked ||
                (!Object.keys(buttons).length &&
                  !Object.keys(answerFieldValues(fields, values)).length &&
                  !answerFieldNotes(fields, notes) &&
                  !note.trim())
              }
              onPress={() => void submit()}
            />
          </>
        )}
      </View>
    </Card>
  );
}
