import styles from './timeline.styles.ts'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { CollapsibleContent, Collapsible, CollapsibleTrigger, Tag } from '@deepseek-ai/dsh-client-ui-components/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ProgressPrecision } from '../policy.ts'
import type { Task } from '../records.ts'
import { formatProgress, formatWeight } from './Progress.tsx'
import { statusTones } from './status.ts'
import { Markdown } from './Markdown.tsx'

/** Read-only revisions stay folded and unmounted until the user opens them. */
export function TaskHistory({
  task,
  decimals,
  locale = 'en',
  t,
}: { task: Task; locale?: string; decimals: ProgressPrecision } & PropsLocale<'timeline'>): ReactNode {
  const [open, setOpen] = useState(false)
  return (
    <Collapsible
      className={styles.timelineTaskHistory}
      open={open}
      onOpenChange={setOpen}>
      <CollapsibleTrigger type="button">
        {t('taskHistory')} <span className={styles.timelineTabCount}>{task.history.length}</span>
      </CollapsibleTrigger>
      <CollapsibleContent>
        {!open ? null : task.history.length === 0 ? (
          <p className={styles.timelineMuted}>{t('emptyTaskHistory')}</p>
        ) : (
          <ol className={styles.timelineAnnotationList}>
            {task.history.toReversed().map((revision, index) => (
              <li key={task.history.length - index} className={styles.timelineAnnotation}>
                <div className={styles.timelineAnnotationHeading}>
                  <time dateTime={new Date(revision.at).toISOString()}>
                    {new Date(revision.at).toLocaleString(locale)}
                  </time>
                  <Tag tone={statusTones[revision.status]}>{t(revision.status)}</Tag>
                </div>
                {revision.title === task.title ? null : <p>{revision.title}</p>}
                <dl className={styles.timelineTaskMetrics}>
                  <div>
                    <dt>{t('progress')}</dt>
                    <dd>
                      {revision.previousProgress === null ||
                    formatProgress(revision.previousProgress, decimals) === formatProgress(revision.progress, decimals)
                        ? ''
                        : `${formatProgress(revision.previousProgress, decimals)}% → `}
                      {formatProgress(revision.progress, decimals)}%
                    </dd>
                  </div>
                  <div>
                    <dt>{t('durationWeight')}</dt>
                    <dd>{formatWeight(revision.weight)}</dd>
                  </div>
                </dl>
                {revision.description ? <Markdown text={revision.description} t={t} /> : null}
                {revision.note ? <Markdown text={revision.note} t={t} /> : null}
                {revision.details ? <Markdown text={revision.details} t={t} /> : null}
              </li>
            ))}
          </ol>
        )}
      </CollapsibleContent>
    </Collapsible>
  )
}
