/** Kokonut owns model and effort selection. Search uses /model and plugins own their panes. */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import {
  AiModelBrandMark, AiModelSelector, type AiModelSelection,
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger,
  IconChevronLeftOutlineRegular, IconSearchOutlineRegular,
  IconWarningOutlineRegular, Tag, Toast, UiButton,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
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
  const state = useSyncExternalStore(directory.subscribe, directory.getSnapshot)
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
  const effortHint = resolveText({ en: '', zh: '思考等级 · 使用左右方向键调整' })
  const models = useMemo(() => orderModelProviders(state.groups).flatMap(group => {
    const provider = { id: group.id, name: group.id === 'deepseek-account' ? t('provider.account') : group.name }
    return group.models.map(model => {
      const reasoning = model.reasoning
      const saved = current?.provider === group.id && current.model === model.id ? current.reasoningEffort : undefined
      const efforts = (reasoning?.efforts ?? [])
        .filter(level => level.id !== 'off' || saved === 'off' || level.id === reasoning?.defaultEffort || !OFF_HIDDEN_PROVIDERS.has(group.id))
        .map(level => {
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
      if (!listed) efforts.push({ id: selected, label: resolveText({ en: selected, zh: chineseEfforts.get(selected) ?? selected }), hint: effortHint })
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
        efforts, selected, adjustable: adjustable && efforts.length > 1,
        showEffort: adjustable || saved !== undefined,
        provider, model,
      }
    })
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
  const active = current === null ? undefined : models.find(option =>
    option.provider.id === current.provider && option.model.id === current.model)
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
    reportFailure: text => { setToast({ seq: ++toastSeq.current, text }) },
  }

  const change = (next: AiModelSelection): void => {
    if (locked || active === undefined) return
    const target = selectionOf(state, next.model)
    if (target === undefined) return
    // Kokonut carries the old slider position across models. Both entry points
    // use the target route's default unless the user moved the current slider.
    const sameRoute = next.model === active.id
    if (sameRoute && (next.effort === effort || !active.efforts.some(level => level.id === next.effort))) return
    const selection = sameRoute ? {
      provider: active.provider.id, model: active.model.id,
      ...(next.effort === PROVIDER_DEFAULT ? {} : { reasoningEffort: next.effort }),
    } : target
    void select(selection).then(result => {
      if (result === undefined || result.ok) return
      const { error } = result
      controls.reportFailure(error.code === 'session/writer-held'
        ? t('error.sessionInUse')
        : t('error.action', { message: `${error.code}: ${error.message}` }))
    })
  }

  const back = (): void => {
    returnTo.current = pane?.key ?? null
    setPane(null)
  }
  return (
    <div ref={picker} className="relative min-w-0" inert={locked} aria-busy={busy}
      title={resolveText({ en: 'Right-click or press Shift+F10 for model options', zh: '右键或按 Shift+F10 打开模型选项' })}
      onContextMenu={event => {
        if (!event.currentTarget.contains(event.target as Node)) return
        event.preventDefault()
        setMenuOpen(true)
      }}
      onKeyDown={event => {
        if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return
        event.preventDefault()
        setMenuOpen(true)
      }}
    >
      {active === undefined ? (
        <UiButton type="button" variant="ghost" size="sm" disabled={locked} onClick={openSearch}>
          {state.status === 'loading' ? t('trigger.loading') : t('trigger.fallback')}
        </UiButton>
      ) : (
        <AiModelSelector models={models} value={{ model: active.id, effort }} onChange={change}
          className={[
            '[&>div]:h-auto [&>div]:bg-transparent [&>div]:px-0 dark:[&>div]:bg-transparent',
            '[&>div>button]:max-w-full [&>div>button>span:nth-child(2)]:truncate',
            '[&_[role=radiogroup]]:max-h-[max(6rem,calc(50dvh-10rem))] [&_[role=radiogroup]]:overflow-y-auto',
            '[&>div>div:has(>[role=radiogroup])]:right-0 [&>div>div:has(>[role=radiogroup])]:left-auto',
            !active.showEffort && '[&>div>button>span:nth-child(3)]:hidden',
            !active.adjustable && '[&_[role=radiogroup]~div]:hidden',
            '[&:lang(zh)_[role=radiogroup]~div>div:has(+[role=slider])]:hidden',
          ].filter(Boolean).join(' ')}
        />
      )}
      <DropdownMenu modal={false} open={menuOpen} onOpenChange={open => {
        setMenuOpen(open)
        if (!open) setPane(null)
      }}>
        <DropdownMenuTrigger asChild>
          <span aria-hidden tabIndex={-1} className="pointer-events-none absolute inset-0" />
        </DropdownMenuTrigger>
        {menuOpen && <Portal>
          <DropdownMenuContent portal={false} ref={menu} side="top" align="end" collisionPadding={12}
            className="w-64" aria-label={pane?.title ?? t('menu.aria')}
            role={pane === null ? 'menu' : 'group'}
            onCloseAutoFocus={event => {
              event.preventDefault()
              if (!openingSearch.current) picker.current?.querySelector('button')?.focus()
              openingSearch.current = false
            }}
            onEscapeKeyDown={event => {
              if (pane === null) return
              event.preventDefault()
              back()
            }}
            onKeyDownCapture={event => {
              if (event.key === 'Tab') {
                event.preventDefault()
                controls.dismiss()
              }
            }}
          >
            {pane === null ? (
              <>
                {active !== undefined && (
                  <DropdownMenuLabel>
                    {renderSlot('conversation.input.model.label', {
                      provider: active.provider, model: active.model, placement: 'trigger', selected: true,
                    }, { fallback: <>
                      {active.icon} {active.model.badge && <Tag tone={active.model.badge.tone}>{resolveText(active.model.badge.text)}</Tag>}
                      {' '}{active.name}
                    </> })}
                  </DropdownMenuLabel>
                )}
                <DropdownMenuItem disabled={controls.locked} onSelect={() => {
                  openingSearch.current = true
                  openSearch()
                }}>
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
                <DropdownMenuItem onSelect={event => { event.preventDefault(); back() }}>
                  <IconChevronLeftOutlineRegular />{pane.title}
                </DropdownMenuItem>
                {renderSlot('conversation.input.model.pane', controls, { entryKey: pane.key })}
              </>
            )}
          </DropdownMenuContent>
        </Portal>}
      </DropdownMenu>
      {toast !== null && <Toast key={toast.seq} text={toast.text} icon={<IconWarningOutlineRegular />}
        anchor={picker.current?.closest<HTMLElement>('[data-composer-card]') ?? null}
        onDone={() => { setToast(null) }} />}
    </div>
  )
}
