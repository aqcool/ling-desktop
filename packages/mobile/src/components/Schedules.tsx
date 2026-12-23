import { useState } from 'react';
import {
  current,
  projects,
  validJob,
  jobTarget,
  runnable,
  sessionTitle,
  type State,
  type Action,
  type Job,
  type Project,
} from '@/lib/demo';
import { useI18n } from '@/lib/i18n';
import { ActionButton, Caption, Card, Field, Info, Row, Segments, Sheet, Toggle } from './Controls';

export function Schedules({
  state,
  dispatch,
  open,
  initialProject,
}: {
  state: State;
  initialProject?: Project;
  dispatch: (action: Action) => void;
  open: (index: number) => void;
}) {
  const { t } = useI18n();
  const [project, setProject] = useState(initialProject ?? current(state).project);
  const [editor, setEditor] = useState<{ index?: number; job: Job }>();
  const [step, setStep] = useState<'edit' | 'confirm' | 'delete'>('edit');
  const device = state[state.host];
  const job = editor?.job;
  const patch = (fields: Partial<Job>) => setEditor((old) => old && { ...old, job: { ...old.job, ...fields } });
  const target = (item: Job) =>
    item.target === undefined ? t('new') : sessionTitle(device.sessions[item.target], t('new'));
  const close = () => {
    setEditor(undefined);
    setStep('edit');
  };
  const summary = (item: Job) =>
    t(item.frequency ?? 'daily') + ' ' + item.time + ' · ' + t(item.enabled ? 'enabled' : 'paused');
  return (
    <>
      <Segments items={projects[state.host]} value={project} label={(item) => item} onChange={setProject} />
      {device.jobs.map((item, index) => {
        if (item.project !== project) return null;
        const { last } = item;
        return (
          <Card key={index}>
            <Row
              icon="schedule"
              link
              label={item.name}
              detail={summary(item)}
              onPress={() => setEditor({ index, job: item })}
            />
            <Info label={t('target')} value={target(item)} />
            {runnable(state) && jobTarget(state, item) ? (
              <Row icon="play" label={t('run')} onPress={() => dispatch({ type: 'run', index })} />
            ) : (
              <Caption>{runnable(state) ? t('edit') : t('engine') + ' · ' + t('stopped')}</Caption>
            )}
            {last !== undefined &&
              (device.sessions[last].archived ? (
                <Row
                  icon="restore"
                  label={t('last') + ' · ' + t('restore')}
                  onPress={() => dispatch({ type: 'restore', index: last })}
                />
              ) : (
                <Row icon="chat" label={t('last')} onPress={() => open(last)} />
              ))}
          </Card>
        );
      })}
      <ActionButton
        icon="plus"
        label={t('newTask')}
        onPress={() =>
          setEditor({ job: { project, name: '', prompt: '', time: '09:00', frequency: 'weekdays', enabled: true } })
        }
      />
      {editor && job && (
        <Sheet
          title={step === 'edit' ? t(editor.index === undefined ? 'newTask' : 'edit') : t(step)}
          close={step === 'edit' ? close : () => setStep('edit')}
        >
          {step === 'edit' ? (
            <>
              <Field label={t('taskName')} value={job.name} onChange={(name) => patch({ name })} />
              <Field label={t('prompt')} value={job.prompt} multiline onChange={(prompt) => patch({ prompt })} />
              <Caption>
                {project} · {t('target')}
              </Caption>
              <Row label={t('new')} checked={job.target === undefined} onPress={() => patch({ target: undefined })} />
              {device.sessions.map(
                (item, target) =>
                  jobTarget(state, { ...job, target }) && (
                    <Row
                      key={target}
                      label={sessionTitle(item, t('new'))}
                      checked={job.target === target}
                      onPress={() => patch({ target })}
                    />
                  )
              )}
              <Segments
                items={['daily', 'weekdays', 'weekend'] as const}
                value={job.frequency ?? 'daily'}
                label={(id) => t(id)}
                onChange={(frequency) => patch({ frequency })}
              />
              <Field label={t('time') + ' · HH:mm'} value={job.time} onChange={(time) => patch({ time })} />
              <Toggle
                label={t(job.enabled ? 'enabled' : 'paused')}
                value={job.enabled}
                onChange={(enabled) => patch({ enabled })}
              />
              <ActionButton
                icon="next"
                label={t('preview')}
                disabled={!validJob(job) || !jobTarget(state, job)}
                onPress={() => setStep('confirm')}
              />
              {editor.index !== undefined && <Row label={t('delete')} icon="trash" onPress={() => setStep('delete')} />}
            </>
          ) : (
            <>
              <Caption>
                {project} · {t('demo')}
              </Caption>
              <Info label={job.name} value={summary(job)} />
              <Info label={t('target')} value={target(job)} />
              <Caption>{job.prompt}</Caption>
              <ActionButton
                icon={step === 'delete' ? 'trash' : 'check'}
                label={t(step === 'delete' ? 'delete' : 'write')}
                onPress={() => {
                  if (step === 'delete' && editor.index !== undefined)
                    dispatch({ type: 'deleteJob', index: editor.index });
                  else dispatch({ type: 'job', index: editor.index, job });
                  close();
                }}
              />
              <Row icon="back" label={t('back')} onPress={() => setStep('edit')} />
            </>
          )}
        </Sheet>
      )}
    </>
  );
}
