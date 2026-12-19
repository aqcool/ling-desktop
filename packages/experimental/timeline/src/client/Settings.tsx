import styles from './timeline.styles.ts'
import { useCallback, useId, useRef } from 'react'
import type { ReactNode } from 'react'
import {
  UiTextarea, UiInput, UiSwitch, NativeSelectOption, NativeSelect, UiLabel, TooltipContent, UiButton, TooltipTrigger,
  UiTooltip, IconPlusOutlineRegular, IconQuestionOutlineRegular, IconTrashOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ObservableSnapshot, PropsStore } from '@deepseek-ai/dsh-client-store'
import type { ConfigFormSnapshot } from '@deepseek-ai/dsh-client-ui-settings/client'
import type { Config } from '../config.ts'
import defaults from '../defaults.ts'
import type { createSettingsStore } from './store.ts'
import { formatPeriod, reportPeriods, validReportPeriods } from '../periods.ts'
import {
  HISTORY_MS,
  languages,
  languageText,
  outputLanguages,
  MINUTE_MS,
  PROMPT_LIMIT,
  progressPrecisions,
} from '../policy.ts'

export type EditableSettings = Pick<
  Config,
  | 'language'
  | 'progressDecimals'
  | 'segmentedProgress'
  | 'allowTodo'
  | 'autoOpenSidebar'
  | 'reminderIterations'
  | 'reportsEnabled'
  | 'taskPrompt'
  | 'summaryPrompt'
  | 'levelPrompts'
> & { periods: number[] }
export interface SettingsInjected {
  hooks: { locale: ObservableSnapshot<{ active: string }>; settings: ObservableSnapshot<ConfigFormSnapshot<Config>> }
  save: (value: EditableSettings, revision: number | undefined) => Promise<boolean>
}
type SettingsProps = PropsRuntime<'plugins.bundle.config'> &
  PropsLocale<'timeline'> &
  PropsStore<ReturnType<typeof createSettingsStore>> &
  InjectFace<SettingsInjected>

/** Materialize previous per-rollup overrides before saving level-specific instructions. */
export function editableSettings(value: Config): EditableSettings {
  const periods = reportPeriods(value)
  return {
    language: value.language,
    progressDecimals: value.progressDecimals,
    segmentedProgress: value.segmentedProgress,
    allowTodo: value.allowTodo,
    autoOpenSidebar: value.autoOpenSidebar,
    reminderIterations: value.reminderIterations,
    reportsEnabled: value.reportsEnabled,
    taskPrompt: value.taskPrompt,
    summaryPrompt: value.summaryPrompt,
    periods,
    levelPrompts: periods.map((_, index) => value.levelPrompts[index] ?? ''),
  }
}

function OptionHelp({ text }: { text: string }) {
  return (
    <UiTooltip openOnClick>
      <TooltipTrigger asChild>
        <UiButton variant="ghost" size="icon-sm" type="button" className={styles.timelineOptionHelp} aria-label={text}>
          <IconQuestionOutlineRegular size={14} />
        </UiButton>
      </TooltipTrigger>
      <TooltipContent side="top" portal maxWidth={280}>{text}</TooltipContent>
    </UiTooltip>
  )
}

function PromptCount({ length, locale }: { length: number; locale: string }) {
  return (
    <div className={`${styles.timelinePromptFoot} ${styles.timelineMuted}`}>
      {length.toLocaleString(locale)} / {PROMPT_LIMIT.toLocaleString(locale)}
    </div>
  )
}

/** The delete button of one level row; its own component binds that row to the shared handler. */
function RemoveLevelButton({ index, label, disabled, onRemove }: {
  readonly index: number
  readonly label: string
  readonly disabled: boolean
  readonly onRemove: (index: number) => void
}) {
  const remove = useCallback((): void => { onRemove(index) }, [index, onRemove])
  return (
    <UiButton type="button" variant="ghost"
      className={`${styles.timelineIconButton} ${styles.timelineDelete}`}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={remove}>
      <IconTrashOutlineRegular size={17} />
    </UiButton>
  )
}

/**
 * Edit Timeline settings from its plugin detail page.
 * @param props Localized settings, draft store and save action.
 * @returns The settings form.
 */
export function Settings({ useSettings, useLocale, useStore, actions, save, t }: SettingsProps): ReactNode {
  const field = useId()
  const locale = useLocale(value => value.active)
  const source = useSettings(value => value)
  const state = useStore(value => value)
  const pending = useRef(false)
  const { draft } = state
  const value = state.draft ?? (source.value === undefined ? undefined : editableSettings(source.value))
  const periods = value?.periods ?? []
  const lastPeriod = periods.at(-1) ?? 0
  const level = Math.min(state.level, periods.length - 1)
  const selectedPeriod = periods[level]
  const summaryPrompt = (level < 0 ? value?.summaryPrompt : value?.levelPrompts[level]) ?? ''
  const unitAt = useCallback(
    (index: number, period: number): 'minute' | 'hour' =>
      state.units[index] ?? (period >= 3600000 && period % 3600000 === 0 ? 'hour' : 'minute'),
    [state.units],
  )
  const edit = useCallback((value: EditableSettings, patch: Partial<EditableSettings>) => {
    actions.update({
      draft: { ...value, ...patch },
      revision: state.draft === null ? source.revision : state.revision,
      messageKey: null,
    })
  }, [actions, source.revision, state.draft, state.revision])
  const submit = useCallback(async (draft: EditableSettings) => {
    if (pending.current) return
    pending.current = true
    actions.update({ saving: true, messageKey: null })
    try {
      const accepted = await save(draft, state.revision)
      actions.update(accepted ? { draft: null, messageKey: 'saved' } : { messageKey: 'saveFailed' })
    } catch {
      actions.update({ messageKey: 'saveFailed' })
    } finally {
      pending.current = false
      actions.update({ saving: false })
    }
  }, [actions, save, state.revision])
  const discardDraft = useCallback(() => { actions.update({ draft: null, messageKey: null }) }, [actions])
  const submitDraft = useCallback((): void => {
    /* v8 ignore next -- the save button wires this handler only while a draft exists */
    if (draft === null) return
    void submit(draft)
  }, [draft, submit])
  const editSegmentedProgress = useCallback((segmentedProgress: boolean): void => {
    /* v8 ignore next -- the controls render only after the settings load */
    if (value === undefined) return
    edit(value, { segmentedProgress })
  }, [edit, value])
  const editAllowTodo = useCallback((replaceTodo: boolean): void => {
    /* v8 ignore next -- the controls render only after the settings load */
    if (value === undefined) return
    edit(value, { allowTodo: !replaceTodo })
  }, [edit, value])
  const editAutoOpenSidebar = useCallback((autoOpenSidebar: boolean): void => {
    /* v8 ignore next -- the controls render only after the settings load */
    if (value === undefined) return
    edit(value, { autoOpenSidebar })
  }, [edit, value])
  const editReportsEnabled = useCallback((reportsEnabled: boolean): void => {
    /* v8 ignore next -- the controls render only after the settings load */
    if (value === undefined) return
    edit(value, { reportsEnabled })
  }, [edit, value])
  const resetPrompt = useCallback((): void => {
    /* v8 ignore next -- the prompt editor renders only after the settings load */
    if (value === undefined) return
    edit(value, level < 0
      ? { summaryPrompt: defaults.summaryPrompt }
      : { levelPrompts: value.levelPrompts.map((prompt, index) => index === level ? '' : prompt) })
  }, [edit, level, value])
  const resetTaskPrompt = useCallback((): void => {
    /* v8 ignore next -- the task prompt editor renders only after the settings load */
    if (value === undefined) return
    edit(value, { taskPrompt: defaults.taskPrompt })
  }, [edit, value])
  const removeLevel = useCallback((index: number): void => {
    /* v8 ignore next -- the level rows render only after the settings load */
    if (value === undefined) return
    edit(value, {
      periods: periods.filter((_, position) => position !== index),
      levelPrompts: value.levelPrompts.filter((_, position) => position !== index),
    })
    actions.update({
      level: level === index ? -1 : level > index ? level - 1 : level,
      units: periods.map((period, position) => unitAt(position, period)).filter((_, position) => position !== index),
    })
  }, [actions, edit, level, periods, unitAt, value])
  const invalidReminder =
    value !== undefined && (!Number.isSafeInteger(value.reminderIterations) || value.reminderIterations < 1)
  const invalid =
    value !== undefined &&
    (invalidReminder ||
      !languages.includes(value.language) ||
      !progressPrecisions.includes(value.progressDecimals) ||
      !validReportPeriods(periods) ||
      value.taskPrompt.length > PROMPT_LIMIT ||
      !value.summaryPrompt.trim() ||
      value.summaryPrompt.length > PROMPT_LIMIT ||
      value.levelPrompts.some(prompt => prompt.length > PROMPT_LIMIT))
  const nativeSelectHandlers = {
    onChange: (event) => {
      if (value === undefined) return

      const language = languages.find(item => item === event.currentTarget.value)
      if (language !== undefined) edit(value, { language })
    },
  } satisfies React.ComponentProps<typeof NativeSelect>
  const nativeSelectHandlers2 = {
    onChange: (event) => {
      if (value === undefined) return

      const progressDecimals = progressPrecisions.find(
        precision => String(precision) === event.currentTarget.value,
      )
      if (progressDecimals !== undefined) edit(value, { progressDecimals })
    },
  } satisfies React.ComponentProps<typeof NativeSelect>
  const inputHandlers = { onChange: (event) => {
    if (value === undefined) return
    edit(value, { reminderIterations: Number(event.currentTarget.value) })
  } } satisfies React.ComponentProps<typeof UiInput>
  const buttonHandlers = { onClick: () => { actions.update({ level: -1 })
  } } satisfies React.ComponentProps<typeof UiButton>
  const addLevelHandlers = {
    onClick: () => {
      if (value === undefined) return
      edit(value, {
        periods: [...periods, Math.min(lastPeriod * 2, HISTORY_MS)],
        levelPrompts: [...value.levelPrompts, ''],
      })
      actions.update({ level: periods.length })
    },
  } satisfies React.ComponentProps<typeof UiButton>
  const promptHandlers = {
    onChange: (event) => {
      if (value === undefined) return

      edit(
        value,
        level < 0
          ? { summaryPrompt: event.currentTarget.value }
          : {
            levelPrompts: value.levelPrompts.map((prompt, index) =>
              index === level ? event.currentTarget.value : prompt,
            ),
          },
      )
    },
  } satisfies React.ComponentProps<typeof UiTextarea>
  const taskPromptHandlers = { onChange: (event) => {
    if (value === undefined) return
    edit(value, { taskPrompt: event.currentTarget.value })
  } } satisfies React.ComponentProps<typeof UiTextarea>
  return (
    <div className={`${styles.dshTimeline} ${styles.timelineSettings}`}>
      <header className={styles.timelinePageHeader}>
        <div className={styles.timelinePageTitle}>
          <h2>{t('settings')}</h2>
          <div className={styles.timelineSaveActions}>
            <span
              role="status"
              className={state.messageKey === 'saveFailed' ? styles.timelineError : styles.timelineMuted}
            >
              {value === undefined
                ? ''
                : state.messageKey === null
                  ? state.draft === null
                    ? t('upToDate')
                    : t('unsaved')
                  : t(state.messageKey)}
            </span>
            {state.draft === null ? null : (
              <UiButton type="button" variant="ghost" disabled={state.saving} onClick={discardDraft}>
                {t('discard')}
              </UiButton>
            )}
            <UiButton type="button" variant="ghost"
              className={styles.timelinePrimary}
              disabled={state.draft === null || state.saving || invalid || !source.writable}
              onClick={draft === null ? undefined : submitDraft}>
              {t(state.saving ? 'saving' : 'save')}
            </UiButton>
          </div>
        </div>
      </header>
      {value === undefined && (
        <p role="status">{t(source.status === 'loading' ? 'loading' : 'settingsUnavailable')}</p>
      )}
      {value !== undefined && (
        <>
          <section className={styles.timelineSettingsSection} aria-label={t('general')}>
            <h2>{t('general')}</h2>
            <div className={styles.timelineConfigControls}>
              <div className={styles.timelineSetting}>
                <div className={styles.timelineSettingLabel}>
                  <UiLabel htmlFor={`${field}-language`}>{t('language')}</UiLabel>
                  <OptionHelp text={t('languageHint')} />
                </div>
                <NativeSelect
                  id={`${field}-language`}
                  value={value.language}
                  disabled={state.saving || !source.writable}
                  {...nativeSelectHandlers}>
                  <NativeSelectOption value="ui">{t('followAppLanguage')}</NativeSelectOption>
                  <NativeSelectOption value="chat">{t('followChatLanguage')}</NativeSelectOption>
                  {outputLanguages.map(language => (
                    <NativeSelectOption key={language} value={language}>
                      {languageText[language].label}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
              <div className={styles.timelineSetting}>
                <div className={styles.timelineSettingLabel}>
                  <UiLabel htmlFor={`${field}-decimals`}>{t('progressDecimals')}</UiLabel>
                  <OptionHelp text={t('progressDecimalsHint')} />
                </div>
                <NativeSelect
                  id={`${field}-decimals`}
                  value={value.progressDecimals}
                  disabled={state.saving || !source.writable}
                  {...nativeSelectHandlers2}>
                  {progressPrecisions.map(precision => (
                    <NativeSelectOption key={precision} value={precision}>
                      {precision}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
              <div className={styles.timelineSwitchControl}>
                <div className={styles.timelineSettingLabel}>
                  <span>{t('segmentedProgress')}</span>
                  <OptionHelp text={t('segmentedProgressHint')} />
                </div>
                <div className={styles.timelineSwitchRow}>
                  <UiSwitch
                    checked={value.segmentedProgress}
                    aria-label={t('segmentedProgress')}
                    disabled={state.saving || !source.writable}
                    onCheckedChange={editSegmentedProgress} />
                </div>
              </div>
            </div>
          </section>
          <section className={styles.timelineSettingsSection} aria-label={t('taskTracking')}>
            <h2>{t('taskTracking')}</h2>
            <div className={styles.timelineConfigControls}>
              <div className={styles.timelineSwitchControl}>
                <div className={styles.timelineSettingLabel}>
                  <span>{t('replaceTodo')}</span>
                  <OptionHelp text={t('replaceTodoHint')} />
                </div>
                <div className={styles.timelineSwitchRow}>
                  <UiSwitch
                    checked={!value.allowTodo}
                    aria-label={t('replaceTodo')}
                    disabled={state.saving || !source.writable}
                    onCheckedChange={editAllowTodo} />
                </div>
              </div>
              <div className={styles.timelineSwitchControl}>
                <div className={styles.timelineSettingLabel}>
                  <span>{t('autoOpenSidebar')}</span>
                  <OptionHelp text={t('autoOpenSidebarHint')} />
                </div>
                <div className={styles.timelineSwitchRow}>
                  <UiSwitch
                    checked={value.autoOpenSidebar}
                    aria-label={t('autoOpenSidebar')}
                    disabled={state.saving || !source.writable}
                    onCheckedChange={editAutoOpenSidebar} />
                </div>
              </div>
              <div className={styles.timelineSetting}>
                <div className={styles.timelineSettingLabel}>
                  <UiLabel htmlFor={`${field}-reminder`}>{t('reminderIterations')}</UiLabel>
                  <OptionHelp text={t('reminderHint')} />
                </div>
                <span className={styles.timelineReminderInput}>
                  <UiInput
                    id={`${field}-reminder`}
                    type="number"
                    min={1}
                    max={Number.MAX_SAFE_INTEGER}
                    step={1}
                    value={value.reminderIterations}
                    aria-invalid={invalidReminder}
                    disabled={state.saving || !source.writable}
                    {...inputHandlers} />
                  <span>{t('iterations')}</span>
                </span>
              </div>
            </div>
          </section>
          {invalid ? (
            <p role="alert" className={styles.timelineError}>
              {t(invalidReminder ? 'invalidReminder' : 'invalidSettings')}
            </p>
          ) : null}
          {!source.writable ? (
            <p role="status" className={styles.timelineMuted}>
              {t('settingsReadOnly')}
            </p>
          ) : null}
          <section className={styles.timelineSettingsSection} aria-label={t('progressReports')}>
            <h2>{t('progressReports')}</h2>
            <div className={styles.timelineSwitchControl}>
              <div className={styles.timelineSettingLabel}>
                <span>{t('reportsEnabled')}</span>
                <OptionHelp text={t('reportsEnabledHint')} />
              </div>
              <div className={styles.timelineSwitchRow}>
                <UiSwitch
                  checked={value.reportsEnabled}
                  aria-label={t('reportsEnabled')}
                  disabled={state.saving || !source.writable}
                  onCheckedChange={editReportsEnabled} />
              </div>
            </div>
            <div className={styles.timelineConfigLayout}>
              <section className={styles.timelineLevels} aria-label={t('hierarchy')}>
                <h3 className={styles.timelineSettingLabel}>
                  {t('hierarchy')}
                  <OptionHelp text={t('hierarchyHint')} />
                </h3>
                <UiButton variant="ghost" size="sm"
                  className={styles.timelineGlobalChoice}
                  aria-pressed={level === -1}
                  {...buttonHandlers}>
                  <strong>{t('globalPrompt')}</strong>
                  <small>{t('globalPromptHint')}</small>
                </UiButton>
                <div className={styles.timelineLevelList}>
                  {periods.map((period, index) => {
                    const buttonHandlers = {
                      onClick: () => { actions.update({ level: index }) },
                    } satisfies React.ComponentProps<typeof UiButton>
                    const periodHandlers = {
                      onChange: (event) => {
                        edit(value, {
                          periods: periods.map((item, position) =>
                            position === index
                              ? Math.round(
                                Number(event.currentTarget.value) *
                                    (unitAt(index, period) === 'hour' ? 3600000 : MINUTE_MS),
                              )
                              : item,
                          ),
                        }) },
                    } satisfies React.ComponentProps<typeof UiInput>
                    const unitHandlers = {
                      onChange: (event) => {
                        const unit = event.currentTarget.value === 'hour' ? 'hour' : 'minute'
                        actions.update({
                          units: periods.map((period, position) =>
                            position === index ? unit : unitAt(position, period),
                          ),
                        })
                      },
                    } satisfies React.ComponentProps<typeof NativeSelect>
                    return (
                      <div className={styles.timelineLevelRow} data-level={index} key={index}>
                        <UiButton variant="ghost" size="sm"
                          className={styles.timelineLevelChoice}
                          aria-pressed={level === index}
                          {...buttonHandlers}>
                          <span className={styles.timelineLevelMarker} aria-hidden="true">
                            {index + 1}
                          </span>
                          <span>
                            <strong>{formatPeriod(period)}</strong>
                            <small>
                              {t('level')} {index + 1}
                            </small>
                          </span>
                        </UiButton>
                        <div className={styles.timelinePeriodInput}>
                          <UiInput
                            aria-label={`${t('period')} ${index + 1}`}
                            type="number"
                            min={unitAt(index, period) === 'hour' ? 1 / 60 : 1}
                            step="any"
                            value={period / (unitAt(index, period) === 'hour' ? 3600000 : MINUTE_MS)}
                            disabled={state.saving || !source.writable}
                            {...periodHandlers} />
                          <NativeSelect
                            aria-label={`${t('unit')} ${index + 1}`}
                            value={unitAt(index, period)}
                            disabled={state.saving || !source.writable}
                            {...unitHandlers}>
                            <NativeSelectOption value="minute">{t('minutes')}</NativeSelectOption>
                            <NativeSelectOption value="hour">{t('hours')}</NativeSelectOption>
                          </NativeSelect>
                        </div>
                        <RemoveLevelButton
                          index={index}
                          label={`${t('removeLevel')} ${index + 1}`}
                          disabled={periods.length <= 1 || state.saving || !source.writable}
                          onRemove={removeLevel}
                        />
                      </div>
                    )
                  })}
                  <UiButton variant="ghost" size="icon-sm"
                    className={styles.timelineAddLevel}
                    aria-label={t('addLevel')}
                    title={t('addLevel')}
                    disabled={
                      periods.length >= 5 ||
                      lastPeriod >= HISTORY_MS ||
                      invalid ||
                      state.saving ||
                      !source.writable
                    }
                    {...addLevelHandlers}>
                    <IconPlusOutlineRegular size={20} />
                  </UiButton>
                </div>
              </section>
              <section className={styles.timelinePromptEditor} aria-label={t('prompt')}>
                <div className={styles.timelineHeading}>
                  <div>
                    <h3>
                      {selectedPeriod === undefined
                        ? t('globalPrompt')
                        : `${t('levelSummary', { level: level + 1, period: formatPeriod(selectedPeriod) })} ${t('levelPrompt')}`}
                    </h3>
                  </div>
                  <UiButton type="button" variant="ghost"
                    disabled={state.saving || !source.writable}
                    title={level < 0 ? t('resetPrompt') : t('resetLevelHint')}
                    onClick={resetPrompt}>
                    {t('resetPrompt')}
                  </UiButton>
                </div>
                <p className={styles.timelineMuted}>{t(level < 0 ? 'basePromptHint' : 'rollupPromptHint')}</p>
                <UiTextarea
                  aria-label={t('prompt')}
                  spellCheck={false}
                  maxLength={PROMPT_LIMIT}
                  value={summaryPrompt}
                  placeholder={level < 0 ? undefined : t('levelPromptPlaceholder')}
                  disabled={state.saving || !source.writable}
                  {...promptHandlers} />
                <PromptCount locale={locale} length={summaryPrompt.length} />
              </section>
            </div>
          </section>
          <section className={`${styles.timelineSettingsSection} ${styles.timelineTaskPrompt}`} aria-label={t('taskPrompt')}>
            <div className={styles.timelineHeading}>
              <h2>{t('taskPrompt')}</h2>
              <UiButton type="button" variant="ghost"
                aria-label={`${t('resetPrompt')}: ${t('taskPrompt')}`}
                disabled={state.saving || !source.writable}
                onClick={resetTaskPrompt}>
                {t('resetPrompt')}
              </UiButton>
            </div>
            <p className={styles.timelineMuted}>{t('taskPromptHint')}</p>
            <div>
              <UiTextarea
                aria-label={t('taskPrompt')}
                rows={4}
                spellCheck={false}
                maxLength={PROMPT_LIMIT}
                value={value.taskPrompt}
                disabled={state.saving || !source.writable}
                {...taskPromptHandlers} />
              <PromptCount locale={locale} length={value.taskPrompt.length} />
            </div>
          </section>
        </>
      )}
    </div>
  )
}
