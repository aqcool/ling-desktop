import { useCallback } from 'react'
import { UiButton, IconClockOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ToolCallViewProps } from '@deepseek-ai/dsh-client-ui-tool/client'
import type { ScheduleId, ScheduleRecord } from '@deepseek-ai/dsh-schedule/client'
import { formatScheduleFrequency, taskName } from './schedule-format.ts'
import { scheduleCreateCardModel } from './schedule-create-card.ts'

/** Task navigation the card receives from its Turn-tail registration. */
export interface ScheduleCreateCardInjected {
  /**
   * Show one created task's detail in the right Sidebar.
   * @param id - Task created by this call.
   */
  readonly openTaskDetail: (id: ScheduleId) => void
}

/** Props of the `schedule_create` transcript card. */
export type ScheduleCreateCardProps = ToolCallViewProps
  & PropsLocale<'schedule.manager'>
  & InjectFace<ScheduleCreateCardInjected>
  & { readonly currentTask?: ScheduleRecord | null }

/**
 * Fields one card reads.
 *
 * The keyed Tool seat also carries the owner's file opener, image loader, and
 * workspace facts; this card reads none of them, so the Turn tail that renders
 * it supplies these fields alone and a template that starts reading another
 * owner field fails to compile here.
 */
export type ScheduleCreateCardInput = Pick<ScheduleCreateCardProps,
  'callId' | 'toolName' | 'block' | 'openTaskDetail' | 't' | 'currentTask'>

/**
 * Render one `schedule_create` call as the created task's card.
 *
 * A settled result yields the task's title, its localized frequency, and the
 * button that opens that task's right-Sidebar detail. A running call, a failed
 * creation, or a replayed result with no complete task renders its title and
 * raw result text with no open action, so the card never presents an identity
 * it does not have.
 * @param props - the settled card payload, injected task navigation, and copy.
 * @returns the created task's transcript card.
 */
export function ScheduleCreateCard({ block, toolName, openTaskDetail, t, currentTask }: ScheduleCreateCardInput) {
  const model = scheduleCreateCardModel(block, toolName)
  const task = currentTask ?? model.task
  const deleted = currentTask === null
  const title = currentTask === undefined || currentTask === null ? model.title : taskName(currentTask)
  const openable = task !== undefined && !deleted
  const openTask = useCallback((): void => {
    /* v8 ignore next -- the copy that opens the task renders only once a complete task is resolved */
    if (task === undefined) return
    openTaskDetail(task.id)
  }, [openTaskDetail, task])
  const handleOpenLabelClick = useCallback(() => { if (task !== undefined) openTaskDetail(task.id) }, [openTaskDetail, task])
  return (
    <div
      className={`relative box-border flex w-full flex-col gap-1.5 overflow-hidden rounded-lg border border-solid border-border bg-[var(--card-fill)] px-2.5 py-2 text-foreground transition-[background-color] duration-120 ease-in-out [--card-fill:var(--card)] [--card-hover:var(--accent)]${openable ? ' [@media(hover:hover)]:hover:bg-[var(--card-hover)]' : ''}`}
      data-tool="schedule_create"
    >
      {openable
        ? (
          <UiButton variant="ghost" size="sm"
            type="button"
            className="absolute inset-0 z-[1] size-full p-0"
            aria-label={t('card.openLabel', { title })}
            onClick={handleOpenLabelClick}
          />
        )
        : null}
      <div className="pointer-events-none relative z-[2] flex min-h-11 min-w-0 items-center gap-2.5">
        <span className="box-border grid size-10 flex-none place-items-center rounded-lg border border-solid border-border bg-card text-muted-foreground [&_svg]:flex-none"><IconClockOutlineRegular size={18} /></span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-sm leading-5 font-medium">{title}</span>
          {task !== undefined
            ? <span className="truncate text-xs leading-4 text-muted-foreground">{deleted ? t('card.deleted') : formatScheduleFrequency(task, t)}</span>
            : null}
        </span>
        {openable
          ? (
            <UiButton type="button" variant="outline" size="sm"
              className="pointer-events-auto flex-none"
              onClick={openTask}>{t('card.open')}</UiButton>
          )
          : null}
      </div>
      {task === undefined && model.output !== null ? <pre className="relative z-[2] m-0 overflow-hidden text-xs leading-4 whitespace-pre-wrap wrap-anywhere text-muted-foreground">{model.output}</pre> : null}
    </div>
  )
}
