/** User controls for the default subagent route and model-selectable delegation in every session. */

import { useCallback, useId, useState } from 'react'
import {
  UiSwitch, MenuNavigation, DropdownMenu, FieldSet, FieldLegend, UiButton, UiCheckbox, UiLabel, IconChevronDownOutlineRegular,
  type MenuEntry, DropdownMenuContent, DropdownMenuTrigger } from '@deepseek-ai/dsh-client-ui-components/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {
  SubagentModelCandidate,
  SubagentModelSelectionCardFace,
  SubagentModelSelectionCardState,
} from './subagent-model-selection-card-controller.ts'

/** Plain model state and callbacks supplied by the owning Subagent card. */
export type SubagentModelSelectionFieldsProps = PropsLocale<'settings.subagent'>
  & Pick<SubagentModelSelectionCardFace, 'toggleEnabled' | 'toggleModel' | 'retryCatalog' | 'selectDefault'>
  & { state: SubagentModelSelectionCardState }

/** Candidates split into advertised provider groups and stored routes no adapter advertises. */
function groupCandidates(candidates: readonly SubagentModelCandidate[]) {
  const groups = new Map<string, {
    providerName: string
    candidates: SubagentModelCandidate[]
  }>()
  const unavailable: SubagentModelCandidate[] = []
  for (const candidate of candidates) {
    if (!candidate.available) {
      unavailable.push(candidate)
      continue
    }
    const group = groups.get(candidate.provider)
    if (group === undefined) {
      groups.set(candidate.provider, {
        providerName: candidate.providerName,
        candidates: [candidate],
      })
    } else {
      group.candidates.push(candidate)
    }
  }
  return { groups, unavailable }
}

/**
 * Render the default route, the default-off preference, and its exact adapter-route choices.
 * @param props - locale copy, the card snapshot, and its actions.
 * @returns the default model, model permission, and route choices inside the shared card.
 */
export function SubagentModelSelectionFields(props: SubagentModelSelectionFieldsProps) {
  const { t, state, selectDefault } = props
  const defaultId = useId()
  const [open, setOpen] = useState(false)
  const disabled = !state.writable || state.saving
  if (open && disabled) setOpen(false)
  const { groups: availableGroups, unavailable } = groupCandidates(state.candidates)
  const defaults = groupCandidates(state.defaultCandidates)
  const inherit = t('subagentDefaultModelInherit')
  const defaultKey = state.defaultKey ?? ''
  const items: MenuEntry[] = [{ id: '', label: inherit }]
  let defaultLabel = inherit
  for (const [provider, group] of defaults.groups) {
    items.push({ type: 'label', id: `provider:${provider}`, text: group.providerName })
    for (const model of group.candidates) {
      const fullName = `${model.modelName} · ${group.providerName}`
      items.push({ id: model.key, label: (
        <>
          <span aria-hidden="true" title={model.modelName}>{model.modelName}</span>
          <span className="sr-only">{fullName}</span>
        </>
      ) })
      if (model.key === defaultKey) defaultLabel = fullName
    }
  }
  if (defaults.unavailable.length > 0) {
    items.push({ type: 'label', id: 'unavailable', text: t('subagentModelSelectionUnavailableGroup') })
    for (const model of defaults.unavailable) {
      const label = `${model.provider}/${model.model}`
      items.push({ id: model.key, label })
      if (model.key === defaultKey) defaultLabel = label
    }
  }
  const renderCandidate = (candidate: SubagentModelCandidate) => {
    const checkboxHandlers = { onCheckedChange: () => { props.toggleModel(candidate.key) } }
    return (
      <UiLabel key={candidate.key} className="flex items-start gap-2.5 px-2 py-1.5">
        <UiCheckbox

          className="mt-0.5 shrink-0"
          checked={candidate.selected}
          disabled={!state.writable || state.saving}
          {...checkboxHandlers}
        />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-medium text-foreground">{candidate.modelName}</span>
          <span className="truncate text-xs text-muted-foreground">{`${candidate.providerName} · ${candidate.provider}/${candidate.model}`}</span>
        </span>
        {!candidate.available
          ? <span className="shrink-0 rounded-full bg-amber-500/10 px-2 py-0.5 text-xs text-amber-700 dark:text-amber-300">{t('subagentModelSelectionUnavailable')}</span>
          : null}
      </UiLabel>
    )
  }
  const catalogFeedback = (
    <>
      {state.catalogStatus === 'loading'
        ? <p className="m-0 text-xs text-muted-foreground" role="status">{t('subagentModelSelectionLoading')}</p>
        : null}
      {state.catalogStatus === 'error'
        ? (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-destructive/25 bg-destructive/5 px-3 py-2 text-xs text-destructive" role="alert">
            <span>{t('subagentModelSelectionLoadFailed')}</span>
            <UiButton variant="destructive" size="sm" type="button" disabled={state.saving} onClick={props.retryCatalog}>
              {t('subagentModelSelectionRetry')}
            </UiButton>
          </div>
        )
        : null}
      {state.catalogPartial
        ? <p className="m-0 text-xs text-muted-foreground">{t('subagentModelSelectionPartial')}</p>
        : null}
    </>
  )
  const closeMenu = useCallback((): void => { setOpen(false) }, [])
  const selectDefaultRoute = useCallback((key: string): void => {
    setOpen(false)
    if (key !== defaultKey) selectDefault(key === '' ? undefined : key)
  }, [defaultKey, selectDefault])
  const handleButtonClick = useCallback(() => { setOpen(!open) }, [setOpen, open])
  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <UiLabel  id={`${defaultId}-label`} htmlFor={defaultId}>{t('subagentDefaultModel')}</UiLabel>
          <p className="m-0 text-xs leading-relaxed text-muted-foreground" id={`${defaultId}-hint`}>{t('subagentDefaultModelHint')}</p>
        </div>
        <DropdownMenu open={open} modal={false}>
          <MenuNavigation
            className="shrink-0"
            portal align="end" autoFocus minWidthFromAnchor
            open={open} onClose={closeMenu}
            items={items} selectedId={defaultKey}
            onSelect={selectDefaultRoute}
            anchor={(
              <UiButton variant="outline" size="sm" type="button" id={defaultId} className="inline-flex max-w-[240px] items-center gap-1.5 disabled:cursor-not-allowed disabled:opacity-50" disabled={disabled}
                aria-haspopup="menu" aria-expanded={open}
                aria-labelledby={`${defaultId}-label ${defaultId}-value`} aria-describedby={`${defaultId}-hint`}
                onClick={handleButtonClick}>
                <span id={`${defaultId}-value`} className="min-w-0 truncate">{defaultLabel}</span>
                <IconChevronDownOutlineRegular size={12} className="shrink-0 text-muted-foreground" />
              </UiButton>
            )} >
            {({ anchor, anchorProps, triggerProps, content }) => (
              <span {...anchorProps}>
                {anchor}
                {triggerProps !== undefined && <DropdownMenuTrigger asChild><span {...triggerProps} /></DropdownMenuTrigger>}
                {content !== undefined && <DropdownMenuContent {...content} />}
              </span>
            )}
          </MenuNavigation>
        </DropdownMenu>
      </div>
      {!state.enabled && catalogFeedback}
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-4">
          <span className="text-sm font-medium text-foreground">{t('subagentModelSelectionToggle')}</span>
          <UiSwitch
            checked={state.enabled}
            aria-label={t('subagentModelSelectionToggle')}
            disabled={!state.writable || state.saving}
            onCheckedChange={props.toggleEnabled} />
        </div>
        <p className="m-0 text-xs leading-relaxed text-muted-foreground">
          {t(state.enabled ? 'subagentModelSelectionChoose' : 'subagentModelSelectionOff')}
        </p>
      </div>
      {state.enabled
        ? (
          <div className="flex flex-col gap-2">
            {catalogFeedback}
            {state.candidates.length > 0
              ? (
                <FieldSet className="m-0 flex flex-col gap-2 rounded-xl border border-border/70 p-3">
                  <FieldLegend className="px-1 text-xs font-medium text-muted-foreground">{t('subagentModelSelectionAllowed')}</FieldLegend>
                  {[...availableGroups].map(([provider, group]) => (
                    <div key={provider} className="flex flex-col gap-0.5">
                      <div className="px-2 py-1 text-xs font-medium text-muted-foreground">{group.providerName}</div>
                      {group.candidates.map(renderCandidate)}
                    </div>
                  ))}
                  {unavailable.length > 0
                    ? (
                      <div className="flex flex-col gap-0.5">
                        <div className="px-2 py-1 text-xs font-medium text-muted-foreground">{t('subagentModelSelectionUnavailableGroup')}</div>
                        {unavailable.map(renderCandidate)}
                      </div>
                    )
                    : null}
                </FieldSet>
              )
              : state.catalogStatus === 'ready'
                ? <p className="m-0 text-xs text-muted-foreground">{t('subagentModelSelectionEmpty')}</p>
                : null}
            {state.invalid ? <p className="m-0 text-xs text-destructive">{t('subagentModelSelectionRequired')}</p> : null}
          </div>
        )
        : null}
      {state.conflicted
        ? <p className="m-0 rounded-xl border border-amber-500/25 bg-amber-500/[0.08] px-3 py-2 text-xs text-amber-700 dark:text-amber-300" role="status">{t('subagentModelSelectionConflict')}</p>
        : null}
    </>
  )
}
