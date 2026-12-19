import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import {
  AiModelBrandMark, InputGroupButton, IconChevronDownOutlineRegular,
  DropdownMenuRadioGroup, DropdownMenuGroup, DropdownMenuRadioItem, DropdownMenuSeparator,
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger,
  IconChevronLeftOutlineRegular, IconSearchOutlineRegular,
  IconWarningOutlineRegular, Tag, Toast,
} from '@deepseek-ai/dsh-client-ui-components/client'
import type { PropsLocale, PropsRenderSlots, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { chineseEffortHints, chineseEfforts } from './locales.ts'
import { rowId, selectionOf } from './directory.ts'
import { orderModelProviders } from './provider-order.ts'
import type { ModelMenuControls, ModelMenuPaneRef, ModelSelectInjected } from './slots.ts'

const OFF_HIDDEN_PROVIDERS = new Set(['deepseek-account', 'deepseek-official'])
// The picker needs at least one level. The provider default has no wire value.
const PROVIDER_DEFAULT = ''

export function ModelSelect(
  { locked, available, directory, openSearch, load, select, resolveText, t, renderSlot, useDocumentPortal }:
  ModelSelectInjected & Pick<PropsRuntime<'conversation.input.model'>, 'locked' | 'useDocumentPortal'> & PropsLocale<'model'>
    & Omit<PropsRenderSlots<'conversation.input.model.label' | 'conversation.input.model.options' | 'conversation.input.model.pane'>, 'SessionProvider'>,
) {
  const subscribe = useCallback((notify: () => void) => directory.subscribe(notify), [directory])
  const state = useSyncExternalStore(subscribe, () => directory.getSnapshot())
  const Portal = useDocumentPortal()
  const [menuOpen, setMenuOpen] = useState(false)
  const [pane, setPane] = useState<ModelMenuPaneRef | null>(null)
  const [toast, setToast] = useState<{ seq: number; text: string } | null>(null)
  const toastSeq = useRef(0)
  const picker = useRef<HTMLDivElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const returnTo = useRef<string | null>(null)
  const openingSearch = useRef(false)

  const current = state.pending ?? state.current
  const defaultLabel = t('effort.providerDefault')
  const effortHint = t('menu.effort')
  const providers = useMemo(() => orderModelProviders(state.groups).map((group) => {
    const provider = { id: group.id, name: group.id === 'deepseek-account' ? t('provider.account') : group.name }
    const models = group.models.map((model) => {
      const reasoning = model.reasoning
      const saved = current?.provider === group.id && current.model === model.id ? current.reasoningEffort : undefined
      const efforts = (reasoning?.efforts ?? [])
        .filter(level => level.id !== 'off' || saved === 'off' || level.id === reasoning?.defaultEffort || !OFF_HIDDEN_PROVIDERS.has(group.id))
        .map((level) => {
          const label = resolveText({ en: level.name, zh: chineseEfforts.get(level.id) ?? level.name })
          const hint = level.description ?? ''
          return {
            id: level.id, label,
            hint: resolveText({ en: hint, zh: chineseEffortHints.get(hint) ?? (hint || effortHint) }),
          }
        })
      const adjustable = efforts.length > 0 && !(efforts.length === 1 && efforts[0]?.id === 'off')
      if (reasoning?.defaultEffort === undefined || efforts.length === 0) {
        efforts.unshift({ id: PROVIDER_DEFAULT, label: defaultLabel, hint: effortHint || defaultLabel })
      }
      const selected = saved ?? reasoning?.defaultEffort ?? PROVIDER_DEFAULT
      const listed = efforts.some(level => level.id === selected)
      // Keep the saved value visible without making a removed level selectable.
      if (!listed) efforts.push({
        id: selected, label: resolveText({ en: selected, zh: chineseEfforts.get(selected) ?? selected }), hint: effortHint,
      })
      return {
        id: rowId(group.id, model.id), name: model.name,
        description: model.description && state.groups.length > 1
          ? `${provider.name} · ${model.description}`
          : model.description || provider.name,
        icon: (
          <span aria-hidden data-provider-icon={`${group.id} ${group.name}`} data-model-icon={`${model.id} ${model.name}`}>
            <AiModelBrandMark name={model.name} provider={group.id} />
          </span>
        ),
        efforts, selected, listed, adjustable: adjustable && efforts.length > 1,
        showEffort: adjustable || saved !== undefined,
        provider, model,
      }
    })
    return { provider, models }
  }), [state.groups, current, defaultLabel, effortHint, resolveText, t])

  useEffect(() => {
    const surface = menu.current
    if (!menuOpen || surface === null) return
    if (pane !== null) {
      if (!surface.contains(surface.ownerDocument.activeElement)) surface.focus()
    } else if (returnTo.current !== null) {
      const item = Array.from(surface.querySelectorAll<HTMLElement>('[data-model-menu-pane]'))
        .find(node => node.dataset.modelMenuPane === returnTo.current)
      returnTo.current = null
      ;(item ?? surface).focus()
    }
  }, [menuOpen, pane])

  if (!available) return null
  const active = current === null ? undefined : providers.find(group => group.provider.id === current.provider)
    ?.models.find(option => option.model.id === current.model)
  const effort = active?.selected ?? PROVIDER_DEFAULT
  const busy = state.pending !== null
  const loadError = state.routable === null ? state.error : null
  const controls: ModelMenuControls = {
    locked: locked || busy,
    dismiss: () => {
      setMenuOpen(false)
      setPane(null)
      picker.current?.querySelector('button')?.focus()
    },
    reportFailure: (text) => { setToast({ seq: ++toastSeq.current, text }) },
  }

  const change = (id: string, level?: string): void => {
    if (controls.locked) return
    const target = selectionOf(state, id)
    if (target === undefined) return
    if (level === undefined && id === active?.id) return
    if (level !== undefined && (active?.id !== id || level === effort || !active.efforts.some(option => option.id === level))) return
    const selection = level === undefined ? target : {
      provider: target.provider, model: target.model,
      ...(level === PROVIDER_DEFAULT ? {} : { reasoningEffort: level }),
    }
    void select(selection).then((result) => {
      if (result === undefined || result.ok) return
      const { error } = result
      controls.reportFailure(error.code === 'session/writer-held'
        ? t('error.sessionInUse')
        : t('error.action', { message: `${error.code}: ${error.message}` }))
    })
  }

  const back = (event: Event): void => {
    if (pane === null) return
    event.preventDefault()
    returnTo.current = pane.key
    setPane(null)
  }
  const modelHandlers = { onValueChange: change }
  const backHandlers = { onSelect: back }
  const menuHandlers = {
    onOpenChange: (open) => {
      setMenuOpen(open)
      if (!open) setPane(null)
    },
  } satisfies React.ComponentProps<typeof DropdownMenu>
  const contentHandlers = {
    onCloseAutoFocus: (event) => {
      event.preventDefault()
      if (!openingSearch.current) picker.current?.querySelector('button')?.focus()
      openingSearch.current = false
    },
    onEscapeKeyDown: back,
    onKeyDownCapture: (event) => {
      if (event.key === 'Tab') {
        event.preventDefault()
        controls.dismiss()
      }
    },
  } satisfies React.ComponentProps<typeof DropdownMenuContent>
  const searchHandlers = {
    onSelect: () => {
      openingSearch.current = true
      openSearch()
    },
  }
  const effortHandlers = {
    onValueChange: (level: string) => { if (active !== undefined) change(active.id, level) },
  }
  const toastHandlers = { onDone: () => { setToast(null) } }
  return (
    <div ref={picker} className="flex min-w-0 items-center gap-2" inert={locked} aria-busy={busy}
      title={resolveText({ en: 'Right-click or press Shift+F10 for model options', zh: '右键或按 Shift+F10 打开模型选项' })}
      onContextMenu={(event) => {
        if (!event.currentTarget.contains(event.target as Node)) return
        event.preventDefault()
        setMenuOpen(true)
      }}
      onKeyDown={(event) => {
        if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return
        event.preventDefault()
        setMenuOpen(true)
      }}
    >
      <DropdownMenu modal={false} open={menuOpen} {...menuHandlers}>
        <DropdownMenuTrigger asChild>
          <InputGroupButton variant="outline" size="sm" disabled={controls.locked} className="min-w-0 shrink"
            aria-label={active === undefined ? t('trigger.selectAria') : t('trigger.aria', { model: active.name })}>
            {active === undefined ? (state.status === 'loading' ? t('trigger.loading') : t('trigger.fallback'))
              : renderSlot('conversation.input.model.label', {
                provider: active.provider, model: active.model, placement: 'trigger', selected: true,
              }, { fallback: <>
                {active.icon}
                {active.model.badge && <Tag tone={active.model.badge.tone}>{resolveText(active.model.badge.text)}</Tag>}
                <span className="truncate">{active.name}</span>
              </> })}
            <IconChevronDownOutlineRegular />
          </InputGroupButton>
        </DropdownMenuTrigger>
        {menuOpen && <Portal>
          <DropdownMenuContent portal={false} ref={menu} side="top" align="end" collisionPadding={12}
            className="w-64" aria-label={pane?.title ?? t('menu.aria')}
            role={pane === null ? 'menu' : 'group'}
            {...contentHandlers}
          >
            {pane === null ? (
              <>
                <DropdownMenuRadioGroup value={active?.id ?? ''} {...modelHandlers}>
                  {providers.map(({ provider, models }) => models.length > 0 && (
                    <DropdownMenuGroup key={provider.id}>
                      <DropdownMenuLabel>{provider.name}</DropdownMenuLabel>
                      {models.map(option => (
                        <DropdownMenuRadioItem key={option.id} value={option.id} disabled={controls.locked} title={option.description}>
                          {renderSlot('conversation.input.model.label', {
                            provider, model: option.model, placement: 'option', selected: option.id === active?.id,
                          }, { fallback: <>
                            {option.icon}<span className="truncate">{option.name}</span>
                            {option.model.badge && <Tag tone={option.model.badge.tone}>{resolveText(option.model.badge.text)}</Tag>}
                          </> })}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuGroup>
                  ))}
                </DropdownMenuRadioGroup>
                {providers.length > 0 && <DropdownMenuSeparator />}
                <DropdownMenuItem disabled={controls.locked} {...searchHandlers}>
                  <IconSearchOutlineRegular />{t('search.placeholder')}
                </DropdownMenuItem>
                {renderSlot('conversation.input.model.options', { ...controls, openPane: setPane })}
                {state.failures.map(failure => (
                  <DropdownMenuLabel key={failure.id}>
                    {t('warning.groupLoad', {
                      name: failure.id === 'deepseek-account' ? t('provider.account') : failure.name,
                      message: failure.message,
                    })}
                  </DropdownMenuLabel>
                ))}
                {loadError !== null && <DropdownMenuLabel>{loadError}</DropdownMenuLabel>}
                {(state.failures.length > 0 || loadError !== null) && (
                  <DropdownMenuItem disabled={controls.locked || state.status === 'loading'} onSelect={load}>
                    {t('retry')}
                  </DropdownMenuItem>
                )}
              </>
            ) : (
              <>
                <DropdownMenuItem {...backHandlers}>
                  <IconChevronLeftOutlineRegular />{pane.title}
                </DropdownMenuItem>
                {renderSlot('conversation.input.model.pane', controls, { entryKey: pane.key })}
              </>
            )}
          </DropdownMenuContent>
        </Portal>}
      </DropdownMenu>
      {active?.showEffort && (
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <InputGroupButton size="sm" variant="outline" disabled={controls.locked || !active.adjustable}>
              <span className="text-muted-foreground @max-[640px]:sr-only">{effortHint}</span>
              {active.efforts.find(level => level.id === effort)?.label}
              <IconChevronDownOutlineRegular />
            </InputGroupButton>
          </DropdownMenuTrigger>
          <Portal>
            <DropdownMenuContent portal={false} side="top" align="end" className="w-36">
              <DropdownMenuLabel>{effortHint}</DropdownMenuLabel>
              <DropdownMenuRadioGroup value={effort} {...effortHandlers}>
                {active.efforts.map(level => (
                  <DropdownMenuRadioItem key={level.id} value={level.id} title={level.hint}
                    disabled={!active.listed && level.id === effort}>
                    {level.label}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </Portal>
        </DropdownMenu>
      )}
      {toast !== null && <Toast key={toast.seq} text={toast.text} icon={<IconWarningOutlineRegular />}
        anchor={picker.current?.closest<HTMLElement>('[data-composer-card]') ?? null}
        {...toastHandlers} />}
    </div>
  )
}
