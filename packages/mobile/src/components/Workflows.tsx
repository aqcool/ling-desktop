import { useState } from 'react';
import { validFlow, type Workflow } from '@/lib/atlas';
import { writable, type State, type Action } from '@/lib/demo';
import { useI18n } from '@/lib/i18n';
import { ActionButton, Card, Caption, Field, Info, Row, Sheet } from './Controls';

const sample: Workflow = {
  name: '登录体验检查',
  target: 'src/',
  goal: '查看登录逻辑，整理改进建议。',
  steps: '核对按钮状态\n检查失败重试',
};
export function Workflows({ state, dispatch }: { state: State; dispatch: (action: Action) => void }) {
  const { t } = useI18n();
  const { flows, reports } = state.atlas;
  const [index, select] = useState(0);
  const [page, show] = useState<'edit' | 'preview' | 'runTask' | 'reports'>();
  const [draft, setDraft] = useState(sample);
  const [report, setReport] = useState(0);
  const close = () => show(undefined);
  const edit = (i: number) => {
    select(i);
    setDraft(flows[i] ?? sample);
    show('edit');
  };
  const item = page === 'reports' ? reports[report]?.flow : flows[index];
  const canEdit = writable(state);
  const steps =
    item?.steps
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean) ?? [];
  return (
    <>
      <Caption>Atlas · {t('workflows')}</Caption>
      <Card>
        {flows.map((flow, i) => (
          <Row
            key={i}
            icon="workflow"
            label={flow.name}
            detail={flow.target}
            link
            onPress={() => {
              select(i);
              show('preview');
            }}
          />
        ))}
      </Card>
      <ActionButton
        label={t(canEdit ? 'create' : 'readOnly')}
        icon="plus"
        disabled={!canEdit}
        onPress={() => edit(flows.length)}
      />
      <Caption>
        {t('history')} · {reports.length}
      </Caption>
      {reports.map((r, i) => (
        <Card key={reports.length - i}>
          <Row
            label={r.flow.name}
            detail={'#' + (reports.length - i) + ' · ' + r.flow.target}
            icon="check"
            link
            onPress={() => {
              select(r.index);
              setReport(i);
              show('reports');
            }}
          />
        </Card>
      ))}
      {page && (
        <Sheet title={page === 'preview' && item ? item.name : t(page)} close={close}>
          {page === 'edit' ? (
            <>
              {(['name', 'goal', 'target', 'steps'] as const).map((key) => (
                <Field
                  key={key}
                  label={t(key === 'target' ? 'files' : key)}
                  value={draft[key]}
                  multiline={key === 'goal' || key === 'steps'}
                  onChange={(text) => setDraft({ ...draft, [key]: text })}
                />
              ))}
              {!validFlow(flows, index, draft) && (
                <Caption>
                  {t('name')} · {t('goal')} · Atlas / src/ · {t('steps')}
                </Caption>
              )}
              <ActionButton
                icon="check"
                label={t('write')}
                disabled={!canEdit || !validFlow(flows, index, draft)}
                onPress={() => {
                  dispatch({
                    type: 'flow',
                    index,
                    flow: { ...draft, name: draft.name.trim(), target: draft.target.trim() },
                  });
                  show('preview');
                }}
              />
            </>
          ) : (
            item && (
              <>
                <Caption>
                  {item.name} · Atlas / {item.target}
                </Caption>
                <Caption>{item.goal}</Caption>
                <Card>
                  {steps.map((step, i) => (
                    <Info key={i} label={String(i + 1)} value={step} />
                  ))}
                </Card>
                {page === 'reports' && (
                  <>
                    <Caption>建议人工复核「{steps[0]}」。这是模拟报告，未读取实际文件。</Caption>
                    <ActionButton label={t('again')} icon="play" onPress={() => show('runTask')} />
                  </>
                )}
                {page === 'preview' && (
                  <>
                    <ActionButton label={t('runTask')} icon="play" onPress={() => show('runTask')} />
                    {canEdit && <Row label={t('edit')} icon="rename" onPress={() => edit(index)} />}
                  </>
                )}
                {page === 'runTask' && (
                  <>
                    <Caption>{t('demoInfo')}</Caption>
                    <ActionButton
                      icon="play"
                      label={t('confirm') + ' · ' + t('run')}
                      onPress={() => {
                        dispatch({ type: 'runFlow', index });
                        setReport(0);
                        show('reports');
                      }}
                    />
                  </>
                )}
              </>
            )
          )}
        </Sheet>
      )}
    </>
  );
}
