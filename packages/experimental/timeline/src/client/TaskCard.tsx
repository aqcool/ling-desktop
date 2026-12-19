import styles from './timeline.styles.ts'
import { useCallback, useId, useMemo } from 'react'
import type { ReactNode } from 'react'
import {
  TooltipContent, TooltipTrigger, UiTooltip, UiButton, DisclosureRow, IconCheckOutlineRegular, IconChevronRightOutlineRegular,
  IconClockOutlineRegular, IconRightUpOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-components/client'
import type { ToolCallViewProps } from '@deepseek-ai/dsh-client-ui-tool/client'
import type { InjectFace, PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { ConfigFormSnapshot } from '@deepseek-ai/dsh-client-ui-settings/client'
import { z } from 'zod'
import type { Config } from '../config.ts'
import { taskReceiptSchema } from '../records.ts'
import type { Task, Tree } from '../records.ts'
import { MINUTE_MS } from '../policy.ts'
import { formatProgress } from './Progress.tsx'
import { TimelineIcon } from './TimelineIcon.tsx'

export interface TaskCardInjected {
  hooks: { locale: ObservableSnapshot<{ active: string }>; settings: ObservableSnapshot<ConfigFormSnapshot<Config>> }
  openTask: (tree: Tree['id'], task?: Task['id']) => void
}
type TaskCardProps = ToolCallViewProps & PropsLocale<'timeline'> & InjectFace<TaskCardInjected>
const metadataSchema = z.object({ timeline: taskReceiptSchema.nullable() })

/** Render a fixed saved receipt; pending, rejected and older calls keep their ordinary tool details. */
export function TaskCard({
  phase,
  block,
  useDisclosure,
  useSettings,
  useLocale,
  openTask,
  inspect,
  t,
}: TaskCardProps): ReactNode {
  const { expanded, toggle } = useDisclosure()
  const descriptionId = useId()
  const locale = useLocale(value => value.active)
  const decimals = useSettings(value => value.value?.progressDecimals ?? 2)
  const receipt = useMemo(() => {
    if (phase !== 'result' || block.isError) return null
    return metadataSchema.safeParse(block.meta).data?.timeline ?? null
  }, [phase, block])
  const openReceiptTree = useCallback((): void => {
    /* v8 ignore next -- the open button renders only for a parsed receipt */
    if (receipt === null) return
    openTask(receipt.tree)
  }, [openTask, receipt])
  const failed = phase === 'result' && block.isError
  const pending = phase !== 'result'
  const text =
    phase === 'result'
      ? block.content
        .filter(item => item.type === 'text')
        .map(item => item.text)
        .join('\n')
      : ''
  const gap = receipt?.previousAt == null ? null : receipt.at - receipt.previousAt
  const minutes = gap === null ? 0 : Math.floor(gap / MINUTE_MS)
  const hours = Math.floor(minutes / 60)
  const duration =
    minutes < 1
      ? `< 1 ${t('minutes')}`
      : [hours > 0 ? `${hours} ${t('hours')}` : '', minutes % 60 > 0 ? `${minutes % 60} ${t('minutes')}` : '']
        .filter(Boolean)
        .join(' ')
  const gapLabel = t('taskUpdateGap', { duration })
  const percent = (value: number) => `${formatProgress(value, decimals)}%`
  // A change that rounds to the same displayed value shows only that value.
  const change = (before: number, after: number) =>
    percent(before) === percent(after) ? percent(after) : `${percent(before)} → ${percent(after)}`
  const buttonHandlers = { onClick: () => { if (receipt !== null) openTask(receipt.tree) } } satisfies React.ComponentProps<typeof UiButton>
  return (
    <DisclosureRow
      className={styles.timelineToolUpdate}
      icon={<TimelineIcon size={14} />}
      title={t(failed ? 'taskUpdateFailed' : phase === 'start' ? 'taskUpdatePending' : 'taskUpdate')}
      open={expanded}
      expandable={!pending}
      onToggle={toggle}
      running={pending}
      expandOnRowClick
      collapsedContent={
        receipt === null ? null : (
          <span className={styles.timelineToolSummary}>
            <span>{receipt.title}</span>
            <span>{change(receipt.before, receipt.after)}</span>
          </span>
        )
      }
      headerAccessory={
        receipt === null ? null : (
          <UiButton type="button" variant="ghost" size="sm"
            className={styles.timelineCardOpen}
            aria-label={t('openTaskTree')}
            title={t('openTaskTree')}
            onClick={openReceiptTree}>
            <IconRightUpOutlineRegular size={14} />
          </UiButton>
        )
      }
    >
      {receipt === null ? (
        <pre className={failed ? styles.timelineCardFailure : styles.timelineCardRaw}>{text}</pre>
      ) : (
        <section
          className={styles.timelineTaskCard}
          aria-label={receipt.title}
          data-increased={receipt.after > receipt.before}
        >
          <header className={styles.timelineCardHeading}>
            <strong title={receipt.title}>
              <TimelineIcon size={14} />
              <span>{receipt.title}</span>
            </strong>
            <div
              className={styles.timelineCardProgress}
              aria-label={`${t('progress')}: ${change(receipt.before, receipt.after)}`}
            >
              {percent(receipt.before) === percent(receipt.after) ? null : (
                <>
                  <strong>
                    {formatProgress(receipt.before, decimals)}
                    <span>%</span>
                  </strong>
                  <IconChevronRightOutlineRegular size={12} />
                </>
              )}
              <strong>
                {formatProgress(receipt.after, decimals)}
                <span>%</span>
              </strong>
            </div>
          </header>
          <div className={styles.timelineCardMeta}>
            <span>{receipt.branch}</span>
            <span title={new Date(receipt.at).toLocaleString(locale)}>
              <time dateTime={new Date(receipt.at).toISOString()}>
                {new Date(receipt.at).toLocaleTimeString(locale, {
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: false,
                })}
              </time>
              {gap !== null && gap >= 0 ? <> · {gapLabel}</> : null}
            </span>
          </div>
          <ul className={styles.timelineCardTasks}>
            {receipt.tasks.map((task, index) => {
              const buttonHandlers = { onClick: () => { openTask(receipt.tree, task.id) } } satisfies React.ComponentProps<typeof UiButton>
              return (
                <li key={task.id}>
                  <UiTooltip delayMs={500}>
                    <TooltipTrigger asChild>
                      <UiButton variant="ghost" size="sm"
                        type="button"
                        className={styles.timelineCardTask}
                        data-status={task.status}
                        aria-label={`${task.title} · ${t(task.status)} · ${change(task.before, task.after)}`}
                        aria-describedby={task.note ? `${descriptionId}-${index}` : undefined}
                        {...buttonHandlers}>
                        <span className={styles.timelineCardStatus} aria-hidden="true">
                          {task.status === 'done' ? (
                            <IconCheckOutlineRegular size={14} />
                          ) : task.status === 'active' ? (
                            <IconClockOutlineRegular size={14} />
                          ) : (
                            <span className={styles.timelineStatusDot} />
                          )}
                        </span>
                        <span className={styles.timelineCardTaskCopy}>
                          <span>{task.title}</span>
                          <span id={`${descriptionId}-${index}`}>{task.note}</span>
                        </span>
                        {['blocked', 'paused', 'retired'].includes(task.status) ? (
                          <span className={styles.timelineCardState}>{t(task.status)}</span>
                        ) : null}
                        <span className={styles.timelineCardTaskProgress}>
                          {percent(task.before) === percent(task.after) ? null : (
                            <>
                              <span>{percent(task.before)}</span>
                              <IconChevronRightOutlineRegular size={10} />
                            </>
                          )}
                          <span>{percent(task.after)}</span>
                        </span>
                      </UiButton>
                    </TooltipTrigger>
                    <TooltipContent side="top" portal>{`${task.title}\n${t(task.status)}${task.note ? ` · ${task.note}` : ''}`}</TooltipContent>
                  </UiTooltip>
                </li>
              )
            })}
          </ul>
          {receipt.total > receipt.tasks.length ? (
            <UiButton variant="ghost" size="sm" type="button" className={styles.timelineCardMore} {...buttonHandlers}>
              {t('taskUpdateMore', { count: receipt.total - receipt.tasks.length })}
              <IconRightUpOutlineRegular size={14} />
            </UiButton>
          ) : null}
        </section>
      )}
      {receipt !== null || inspect === undefined ? null : (
        <UiButton type="button" variant="ghost" size="sm" className={styles.timelineCardInspect} onClick={inspect}>
          {t('details')}
        </UiButton>
      )}
    </DisclosureRow>
  )
}
