/**
 * Official popupSelect shell: renders one session's PopupSelectController
 * store into the conversation.input.overlay anchor. Unlike the slash menu
 * (combobox — textarea keeps focus), this shell focuses its search input on
 * desktop; phones and tablets require explicit search focus. Typing filters
 * the loaded options locally, Enter and Tab accept the filtered highlight,
 * ↑↓ walk it (wrapping,
 * scrolled into view), and Escape and Shift+Tab dismiss back to the composer.
 * ←→ keep the search input's native caret. Any pointer interaction outside the
 * box dismisses (the click's own target takes focus). Closed state renders
 * null; the overlay slot stays mounted. The card height clamps to the space
 * above the composer.
 */
import { AiModelBrandMark, UiButton, Command, CommandInput, CommandList, CommandGroup, CommandItem, MenuGroup, Popover, PopoverAnchor, PopoverContent, preservePanelFocus, observeStickyMenuGroups } from '@deepseek-ai/dsh-client-ui-components/client'
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useSyncExternalStore } from 'react'
import { IconCheckOutlineRegular, isMobileDevice, RiskConfirmation, useAnchoredMaxHeight } from '@deepseek-ai/dsh-client-ui-components/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { filterOptions } from './popup.ts'
import type { SelectOption } from './contract.ts'
import { groupOptions } from './option-groups.ts'
import type { PopupSelectController } from './popup.ts'

const CARD_CLASS = 'w-(--radix-popover-trigger-width) z-[1100] box-border flex max-h-[320px] min-w-[min(220px,100%)] max-w-full flex-col overflow-hidden p-1 outline-none '
const VIEWPORT_CLASS = 'flex min-h-0 flex-col overflow-y-auto'
const LABEL_CLASS = 'flex min-w-0 flex-[0_1_auto] items-baseline gap-1'
const LABEL_TEXT_CLASS = 'min-w-0 truncate'
const BADGE_CLASS = 'mt-[-1px] flex-none self-start text-xs font-semibold leading-[10px] tracking-[0.2px] text-muted-foreground'
const DETAIL_CLASS = 'min-w-0 flex-1 truncate text-xs text-muted-foreground'
const CHECK_CLASS = 'ml-auto inline-flex flex-none text-foreground [&_svg]:size-[14px]'
const STATUS_CLASS = 'px-2 py-[7px] text-xs text-muted-foreground'
const ERROR_CLASS = 'flex items-center gap-1.5 px-[7px] py-[5px] text-xs text-destructive'
const ERROR_TEXT_CLASS = 'flex-1 overflow-hidden text-ellipsis'
const RETRY_CLASS = 'px-[7px] py-0.5'

/** Design cap on the card height (same MenuDropdown family as the slash menu). */
const MAX_HEIGHT = 320

/** Injected business face of the popupSelect overlay entry. */
export interface PopupSelectInjected {
  /** The session's shell controller (state store + verbs; the view never touches the open-context type). */
  popup: PopupSelectController
}

/** Full shell props: injected face + the locale seat. */
export type PopupSelectViewProps = PopupSelectInjected & PropsLocale<'command'>

/**
 * Render the popupSelect shell overlay entry.
 * @param props - injected face: the session's shell controller; `t` rides the standard locale seat.
 * @returns the select card while open; null while closed.
 */
export function PopupSelectView({ popup, t }: PopupSelectViewProps) {
  const state = useSyncExternalStore(
    fn => popup.state.subscribe(fn),
    () => popup.state.getSnapshot(),
  )
  const anchorRef = useRef<HTMLDivElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const rows = useMemo(() => filterOptions(state.options, state.search),
    [state.options, state.search])
  const groups = useMemo(() => groupOptions(rows), [rows])
  useEffect(() => {
    const viewport = viewportRef.current
    if (viewport === null) return
    return observeStickyMenuGroups(viewport)
  }, [state.open, state.status, state.confirming, groups])
  // The card is bottom-anchored above the composer; clamp the design cap to
  // the space above it, re-measured on every store update.
  const maxHeight = useAnchoredMaxHeight(anchorRef, MAX_HEIGHT, state)
  const active = state.open ? state.active : null

  // The search input keeps focus while arrows move a virtual highlight, so
  // the browser never scrolls the active row into view — do it here.
  useEffect(() => {
    if (active === null) return
    cardRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [active, rows, state.confirming])

  // Any outside pointer interaction dismisses —
  // capture phase so a click landing anywhere else (textarea included)
  // closes the shell before its own handlers run; that click's target then
  // takes focus naturally, so no focusComposer here.
  useEffect(() => {
    if (!state.open || state.confirming !== null) return
    const onPointerDown = (ev: PointerEvent): void => {
      if (cardRef.current !== null && cardRef.current.contains(ev.target as Node)) return
      popup.dismiss()
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => { document.removeEventListener('pointerdown', onPointerDown, true) }
  }, [state.open, state.confirming, popup])

  // Focus the search input after it mounts (separate effect so the ref is populated).
  useEffect(() => {
    if (!state.open || state.confirming !== null) return
    if (isMobileDevice()) return
    searchRef.current?.focus()
  }, [state.open, state.confirming])

  const onKeyDown = useCallback((ev: React.KeyboardEvent<HTMLDivElement>): void => {
    // ArrowLeft/ArrowRight fall through on purpose: the search input keeps
    // its native caret movement.
    if (ev.nativeEvent.isComposing) return
    switch (ev.key) {
      case 'ArrowDown':
        ev.preventDefault()
        popup.move(1)
        return
      case 'ArrowUp':
        ev.preventDefault()
        popup.move(-1)
        return
      case 'Enter':
        ev.preventDefault()
        void popup.select(state.active)
        return
      // Tab settles like Enter and Shift+Tab dismisses like Escape, so the
      // card's keys mean what they mean in the composer. Both must be consumed:
      // the shell HOLDS focus, and native traversal would leave an open card
      // whose search input lost focus.
      case 'Tab':
        // With nothing to settle — still loading, failed, or filtered empty —
        // the keystroke stays the browser's, which is how the error strip's
        // retry button remains reachable.
        if (!ev.shiftKey && (state.status !== 'ready' || rows.length === 0)) return
        ev.preventDefault()
        if (ev.shiftKey) popup.dismiss({ focusComposer: true })
        else void popup.select(state.active)
        return
      case 'Escape':
        ev.preventDefault()
        popup.dismiss({ focusComposer: true })
        return
      default:
    }
  }, [popup, rows.length, state.active, state.status])
  const acknowledgeRisk = useCallback((value: boolean) => { popup.acknowledge(value) }, [popup])
  const cancelRisk = useCallback(() => { popup.cancelConfirmation() }, [popup])
  const confirmRisk = useCallback(() => { void popup.confirm() }, [popup])

  if (!state.open) return null

  const confirmation = state.confirming?.confirmation
  const emptyLabel = state.searchLabels === null
    ? t('status.empty')
    : state.options.length === 0 ? state.searchLabels.empty : state.searchLabels.noResults

  const renderOption = (option: SelectOption, index: number) => {
    const commandItemHandlers = {
      onSelect: () => { void popup.select(index) },
      onMouseEnter: () => { popup.highlight(index) },
    } satisfies React.ComponentProps<typeof CommandItem>
    return (
      <CommandItem key={option.id} value={String(index)} {...commandItemHandlers}
        aria-label={option.badge === undefined ? undefined : `${option.label} ${option.badge}`}
      >
        {option.modelId !== undefined && (
          <span aria-hidden data-provider-icon={option.group && `${option.group.name} ${option.group.label}`}
            data-model-icon={`${option.modelId} ${option.label}`}>
            <AiModelBrandMark name={option.label} provider={option.group?.name} />
          </span>
        )}
        <span className={LABEL_CLASS}>
          <span className={LABEL_TEXT_CLASS}>{option.label}</span>
          {option.badge !== undefined && <sup className={BADGE_CLASS}>{option.badge}</sup>}
        </span>
        {option.detail !== undefined && <span className={DETAIL_CLASS}>{option.detail}</span>}
        {option.active === true && <span className={CHECK_CLASS}><IconCheckOutlineRegular /></span>}
      </CommandItem>
    )
  }
  let optionIndex = 0
  const buttonHandlers = { onClick: () => { popup.retry() } }
  const placeholderHandlers = {
    onValueChange: (value) => { popup.setSearch(value) },
  } satisfies React.ComponentProps<typeof CommandInput>
  return (
    <>
      {state.confirming === null && (
        <Popover open>
          <PopoverAnchor ref={anchorRef} className="pointer-events-none absolute inset-x-0 top-0 h-0" />
          <PopoverContent side="top" align="start" sideOffset={4} collisionPadding={12}
            onOpenAutoFocus={preservePanelFocus} onCloseAutoFocus={preservePanelFocus}
            ref={cardRef}
            className={CARD_CLASS}
            style={{ maxHeight }}
            aria-label={t('overlay.aria', { command: String(state.command) })}
          >
            <Command shouldFilter={false} disablePointerSelection vimBindings={false} value={String(state.active)}
              label={t('search.aria')} onKeyDown={onKeyDown} className="h-auto min-h-0">
              <CommandInput
                ref={searchRef}
                placeholder={state.searchLabels?.placeholder ?? t('search.placeholder')}
                aria-label={t('search.aria')}
                value={state.search}
                readOnly={state.submitting}
                {...placeholderHandlers}
              />
              {state.error !== null && (
                <div className={ERROR_CLASS} role="alert">
                  <span className={ERROR_TEXT_CLASS}>{state.error}</span>
                  {state.status === 'failed' && (
                    <UiButton variant="ghost" size="sm" type="button" className={RETRY_CLASS} {...buttonHandlers}>{t('retry')}</UiButton>
                  )}
                </div>
              )}
              {state.status === 'pending' && <div className={STATUS_CLASS}>{t('status.loading')}</div>}
              {state.submitting && <div className={STATUS_CLASS}>{t('status.applying')}</div>}
              {state.status === 'ready' && rows.length === 0 && <div className={STATUS_CLASS}>{emptyLabel}</div>}
              {state.status === 'ready' && (
                <CommandList ref={viewportRef} label={t('listbox.aria', { command: String(state.command) })} className={VIEWPORT_CLASS}>
                  {groups.map(({ group, rows: groupRows }) => group === undefined
                    ? <CommandGroup key="ungrouped">{groupRows.map(option => renderOption(option, optionIndex++))}</CommandGroup>
                    : <MenuGroup key={`group:${group.name}`} label={group.label}>
                      <CommandGroup value={group.name}>{groupRows.map(option => renderOption(option, optionIndex++))}</CommandGroup>
                    </MenuGroup>)}
                </CommandList>
              )}
            </Command>
          </PopoverContent>
        </Popover>
      )}
      {confirmation !== undefined && (
        <RiskConfirmation
          open
          title={confirmation.title}
          description={confirmation.description}
          acknowledgeLabel={confirmation.acknowledgeLabel}
          cancelLabel={confirmation.cancelLabel}
          closeLabel={t('close')}
          confirmLabel={confirmation.confirmLabel}
          acknowledged={state.acknowledged}
          onAcknowledgedChange={acknowledgeRisk}
          onCancel={cancelRisk}
          onConfirm={confirmRisk}
        />
      )}
    </>
  )
}
