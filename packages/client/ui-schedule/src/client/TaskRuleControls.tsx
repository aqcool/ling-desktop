/** Shared rule controls taken from the existing task detail. */
import { useCallback, type CSSProperties, type ReactNode } from 'react'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { UiButton, UiInput, IconChevronDownOutlineRegular, IconChevronUpOutlineRegular, Pill } from '@deepseek-ai/dsh-client-ui-components/client'
import { ruleLabel, ruleRow } from './task-styles.ts'

const stepperArrow = `inline-flex h-3 w-[17px] cursor-pointer items-center justify-center border-0
 p-0
 disabled:cursor-default group-data-held/editor:disabled:text-foreground`

type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7
const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const
const WEEKDAY_LABELS = {
  1: 'frequency.weekday.1', 2: 'frequency.weekday.2', 3: 'frequency.weekday.3', 4: 'frequency.weekday.4',
  5: 'frequency.weekday.5', 6: 'frequency.weekday.6', 7: 'frequency.weekday.7',
} as const

/** One weekday toggle pill, named by the row's label and toggled in the rule being edited. */
function WeekdayPill({ weekday, selected, disabled, t, onToggle }: {
  readonly weekday: Weekday
  readonly selected: boolean
  readonly disabled: boolean
  readonly t: PropsLocale<'schedule.manager'>['t']
  readonly onToggle: (weekday: Weekday) => void
}) {
  const toggle = useCallback((): void => { onToggle(weekday) }, [onToggle, weekday])
  return <Pill
    className="mr-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
    active={selected}
    disabled={disabled}
    aria-pressed={selected}
    aria-label={t('rule.weekdayOption', { weekday: t(WEEKDAY_LABELS[weekday]) })}
    onClick={toggle}
  >{t(WEEKDAY_LABELS[weekday])}</Pill>
}

/**
 * Render the weekly rule's Weekday row: one pill per weekday, named by the row's
 * label and toggled in the rule the caller is editing.
 * @param props.weekdays - weekdays the rule currently selects, as ISO weekday numbers (Monday is 1).
 * @param props.disabled - whether the rule's controls are read-only.
 * @param props.t - frequency translator owning the weekday labels.
 * @param props.rowId - id builder for the row's label, which names the pill group.
 * @param props.onToggle - toggle one weekday in the rule being edited.
 * @returns the labelled Weekday row.
 */
export function RuleWeekdayRow({ weekdays, disabled, t, rowId, onToggle }: {
  weekdays: readonly number[]
  disabled: boolean
  t: PropsLocale<'schedule.manager'>['t']
  rowId: (name: string) => string
  onToggle: (weekday: Weekday) => void
}): ReactNode {
  return <div className={ruleRow}>
    <span className={ruleLabel} id={rowId('weekday')}>{t('rule.weekday')}</span>
    <div className="flex flex-wrap justify-end gap-1 py-1.5" role="group" aria-labelledby={rowId('weekday')}>
      {WEEKDAYS.map((weekday) => {
        const selected = weekdays.includes(weekday)
        return <WeekdayPill
          key={weekday}
          weekday={weekday}
          selected={selected}
          disabled={disabled}
          t={t}
          onToggle={onToggle}
        />
      })}
    </div>
  </div>
}

/** Inputs of one whole-number stepper of the task rule form. */
interface RuleStepperProps {
  /** Id the row's label points at. */
  readonly id: string
  /** Smallest value the field accepts. */
  readonly min: number
  /** Largest value the field accepts. */
  readonly max: number
  /** Staged value. */
  readonly value: number
  /** Whether every edit is blocked. */
  readonly disabled: boolean
  /** Accessible name of the up arrow. */
  readonly increaseLabel: string
  /** Accessible name of the down arrow. */
  readonly decreaseLabel: string
  /** Stage one clamped whole value. */
  readonly onChange: (value: number) => void
}

/**
 * One whole-number stepper of the task rule form, such as the repeat interval or
 * the day of the month. Values clamp to the field's bounds, and an emptied or
 * fractional input stages nothing, so the staged rule stays valid on every edit.
 * @param props - bounds, staged value, blocking state, arrow labels, and callback.
 * @returns the stepper pill.
 */
export function RuleStepper({ id, min, max, value, disabled, increaseLabel, decreaseLabel, onChange }: RuleStepperProps): ReactNode {
  const clamp = (next: number): number => Math.min(max, Math.max(min, next))
  const handleInputChange = useCallback<NonNullable<React.ComponentProps<typeof UiInput>['onChange']>>((event) => {
    const next = Number(event.target.value)
    if (event.target.value === '' || !Number.isSafeInteger(next)) return
    onChange(clamp(next))
  }, [onChange, clamp])
  const buttonHandlers = { onClick: () => { onChange(clamp(value + 1)) } }
  const buttonHandlers2 = { onClick: () => { onChange(clamp(value - 1)) } }
  return <span
    className="group relative inline-flex h-9 min-w-[72px] items-center justify-center rounded-md bg-muted"
    style={{ '--interval-digits': String(value).length } as CSSProperties}
  >
    <UiInput
      id={id}
      className="box-border h-full w-[calc(var(--interval-digits,1)*1ch+52px)] min-w-[72px] px-[26px] text-center tabular-nums [appearance:textfield] group-data-held/editor:disabled:text-foreground pointer-coarse:text-base [&::-webkit-outer-spin-button]:m-0 [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:m-0 [&::-webkit-inner-spin-button]:appearance-none"
      type="number"
      min={min}
      max={max}
      step={1}
      disabled={disabled}
      value={value}
      onChange={handleInputChange}
    />
    <span className="absolute right-2 flex flex-col gap-0.5 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100">
      <UiButton variant="ghost" size="icon-sm"
        type="button"
        className={stepperArrow}
        aria-label={increaseLabel}
        disabled={disabled || value >= max}
        {...buttonHandlers}
      >
        <IconChevronUpOutlineRegular className="size-3" />
      </UiButton>
      <UiButton variant="ghost" size="icon-sm"
        type="button"
        className={stepperArrow}
        aria-label={decreaseLabel}
        disabled={disabled || value <= min}
        {...buttonHandlers2}
      >
        <IconChevronDownOutlineRegular className="size-3" />
      </UiButton>
    </span>
  </span>
}
