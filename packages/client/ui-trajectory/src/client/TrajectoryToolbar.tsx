/** Trajectory toolbar: timeline and ledger fold controls. */

import { useCallback } from 'react'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import { UiButton, InputGroup, InputGroupAddon, InputGroupInput, UiSwitch, IconSearchOutlineRegular } from '@deepseek-ai/dsh-client-ui-components/client'
import type { NS } from './locales.ts'

const ACTION_CLASS = 'h-7 shrink-0 gap-1 px-2 font-normal'
const ACTION_ICON_CLASS = 'text-sm font-normal font-mono text-muted-foreground'

export interface TrajectoryToolbarProps {
  /** Whether timeline blocks use recorded durations instead of equal widths. */
  actualDuration: boolean
  /** Select recorded-duration or equal-width blocks. */
  onActualDurationChange: (actualDuration: boolean) => void
  /** Whether recorded timing retains idle gaps between operations. */
  actualTime: boolean
  /** Select complete wall-clock timing or idle-compressed timing. */
  onActualTimeChange: (actualTime: boolean) => void
  /** Whether every collapsible turn is currently folded. */
  allTurnsCollapsed: boolean
  /** Fold or expand every collapsible turn. */
  onToggleAllTurns: () => void
  /** Whether every collapsible assistant's tool calls are currently folded. */
  allAssistantsCollapsed: boolean
  /** Fold or expand tool calls under every collapsible assistant. */
  onToggleAllAssistants: () => void
  /** Whether every tool's nested calls are currently folded. */
  allSubCallsCollapsed: boolean
  /** Fold or expand nested calls under every tool. */
  onToggleAllSubCalls: () => void
  /** Current live ledger search query. */
  searchQuery: string
  /** Update the live ledger search query. */
  onSearchQueryChange: (query: string) => void
  /** Translate a toolbar dictionary key. */
  t: TranslateNS<typeof NS>
}

/**
 * Render the sticky trajectory toolbar.
 * @param props - rendered counts and whole-list fold state.
 * @returns the toolbar element.
 */
export function TrajectoryToolbar({
  actualDuration,
  onActualDurationChange,
  actualTime,
  onActualTimeChange,
  allTurnsCollapsed,
  onToggleAllTurns,
  allAssistantsCollapsed,
  onToggleAllAssistants,
  allSubCallsCollapsed,
  onToggleAllSubCalls,
  searchQuery,
  onSearchQueryChange,
  t,
}: TrajectoryToolbarProps) {
  const handleUseActualDurationClick = useCallback(() => {
    onActualDurationChange(!actualDuration)
  }, [onActualDurationChange, actualDuration])
  const searchHandlers = {
    onChange: (event) => { onSearchQueryChange(event.currentTarget.value) },
  } satisfies React.ComponentProps<typeof InputGroupInput>
  return (
    <div className="box-border sticky top-0 z-[4] min-h-[var(--dsh-trajectory-toolbar-height)] w-full flex-none border-b border-solid border-border bg-background" role="toolbar" aria-label={t('toolbar.aria')}>
      <div className="box-border flex min-h-[var(--dsh-trajectory-toolbar-height)] w-full flex-wrap items-center gap-x-2 gap-y-1 px-1.5 py-1">
        <div className="flex min-w-0 flex-[0_1_auto] flex-wrap items-center gap-0.5">
          <UiButton variant={actualDuration ? 'secondary' : 'ghost'} size="sm"
            type="button"
            className="h-7 shrink-0 gap-1 px-2 font-normal"
            aria-label={t('toolbar.useActualDuration')}
            aria-pressed={actualDuration}
            title={actualDuration ? t('toolbar.useEqualWidth') : t('toolbar.useActualDuration')}
            onClick={handleUseActualDurationClick}
          >
            <svg
              className="size-3 flex-none stroke-current [stroke-width:1.25] [stroke-linecap:round] [stroke-linejoin:round]"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
            >
              <circle cx="8" cy="8" r="5.25" />
              <path d="M8 4.75V8l2.25 1.5" />
            </svg>
            {t('toolbar.duration')}
          </UiButton>
          <UiSwitch hidden className="hidden" aria-label={t('toolbar.actualTime')} checked={actualTime} onCheckedChange={onActualTimeChange} />
          <UiButton variant="ghost" size="sm"
            type="button"
            className={ACTION_CLASS}
            aria-label={allTurnsCollapsed ? t('toolbar.expandTurns') : t('toolbar.collapseTurns')}
            aria-pressed={allTurnsCollapsed}
            title={allTurnsCollapsed ? t('toolbar.expandTurns') : t('toolbar.collapseTurns')}
            onClick={onToggleAllTurns}
          >
            <span className={ACTION_ICON_CLASS} aria-hidden="true">
              {allTurnsCollapsed ? '⊞' : '⊟'}
            </span>
            {t('toolbar.turns')}
          </UiButton>
          <UiButton variant="ghost" size="sm"
            type="button"
            className={ACTION_CLASS}
            aria-label={allAssistantsCollapsed ? t('toolbar.expandCalls') : t('toolbar.collapseCalls')}
            aria-pressed={allAssistantsCollapsed}
            title={allAssistantsCollapsed ? t('toolbar.expandCalls') : t('toolbar.collapseCalls')}
            onClick={onToggleAllAssistants}
          >
            <span className={ACTION_ICON_CLASS} aria-hidden="true">
              {allAssistantsCollapsed ? '⊞' : '⊟'}
            </span>
            {t('toolbar.calls')}
          </UiButton>
          <UiButton variant="ghost" size="sm"
            type="button"
            className={ACTION_CLASS}
            aria-label={allSubCallsCollapsed ? t('toolbar.expandSubCalls') : t('toolbar.collapseSubCalls')}
            aria-pressed={allSubCallsCollapsed}
            title={allSubCallsCollapsed ? t('toolbar.expandSubCalls') : t('toolbar.collapseSubCalls')}
            onClick={onToggleAllSubCalls}
          >
            <span className={ACTION_ICON_CLASS} aria-hidden="true">
              {allSubCallsCollapsed ? '⊞' : '⊟'}
            </span>
            {t('toolbar.subCalls')}
          </UiButton>
        </div>
        <InputGroup className="ml-auto h-7 min-w-[84px] flex-[0_1_164px]">
          <InputGroupAddon className="py-0"><IconSearchOutlineRegular /></InputGroupAddon>
          <InputGroupInput
            type="search"
            className="h-full min-w-0 [&::-webkit-search-cancel-button]:size-3 [&::-webkit-search-cancel-button]:cursor-pointer"
            aria-label={t('toolbar.search')}
            placeholder={t('toolbar.searchPlaceholder')}
            value={searchQuery}
            {...searchHandlers}
          />
        </InputGroup>
      </div>
    </div>
  )
}
