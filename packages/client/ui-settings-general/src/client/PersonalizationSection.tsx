/** Desktop-only user instructions, shared across settings navigation. */
import { useCallback, useId } from 'react'
import { createSnapshotStore, type ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import { UiButton, UiTextarea } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { DesktopInstructionsBridge } from '../types.ts'

interface EditorState {
  phase: 'idle' | 'loading' | 'loadFailed' | 'ready' | 'saving' | 'saveFailed' | 'conflict' | 'saved'
  baseline: string
  draft: string
  maxBytes: number
}

interface Editor {
  hooks: { editor: ObservableSnapshot<EditorState> }
  edit: (text: string) => void
  save: () => Promise<void>
  reset: () => Promise<void>
}

function bytes(text: string): number {
  return new TextEncoder().encode(text).length
}

/**
 * @param bridge - Local desktop file access.
 * @returns A plugin-owned draft. Read on entry unless a draft or operation is still active.
 */
export function createPersonalizationEditor(bridge: DesktopInstructionsBridge): Editor {
  const state = createSnapshotStore<EditorState>({ phase: 'idle', baseline: '', draft: '', maxBytes: 0 })
  async function reset() {
    const current = state.getSnapshot()
    if (current.phase === 'loading' || current.phase === 'saving') return
    state.set({ ...current, phase: 'loading' })
    try {
      const { content, maxBytes } = await bridge.read()
      state.set({ phase: 'ready', baseline: content, draft: content, maxBytes })
    } catch {
      state.set({ ...current, phase: 'loadFailed' })
    }
  }
  return {
    hooks: { editor: {
      getSnapshot: () => state.getSnapshot(),
      subscribe(listener) {
        const current = state.getSnapshot()
        if (current.draft === current.baseline) void reset()
        return state.subscribe(listener)
      },
    } },
    reset,
    edit(draft) {
      const current = state.getSnapshot()
      state.set({ ...current, draft, phase: current.phase === 'conflict' ? 'conflict' : 'ready' })
    },
    async save() {
      const current = state.getSnapshot()
      const { phase, draft, baseline, maxBytes } = current
      if ((phase !== 'ready' && phase !== 'saveFailed') || draft === baseline || bytes(draft) > maxBytes) return
      state.set({ ...current, phase: 'saving' })
      try {
        const result = await bridge.save(baseline, draft)
        if (result === 'conflict') state.set({ ...current, phase: 'conflict' })
        else state.set({ ...current, phase: 'saved', baseline: draft })
      } catch {
        state.set({ ...current, phase: 'saveFailed' })
      }
    },
  }
}

type Props = PropsRuntime<'settings.section'> & PropsLocale<'settings'> & InjectFace<Editor>

/**
 * @param props - Editor snapshot, local operations and settings copy.
 * @returns The single-page personalization form.
 */
export function PersonalizationSection({ t, useEditor, edit, save, reset }: Props) {
  const { phase, draft, baseline, maxBytes } = useEditor(value => value)
  const hint = useId()
  const handleSave = useCallback(() => { void save() }, [save])
  const handleReset = useCallback(() => { void reset() }, [reset])
  const loading = phase === 'idle' || phase === 'loading'
  const busy = loading || phase === 'saving'
  const dirty = draft !== baseline
  const used = bytes(draft)
  const over = used > maxBytes
  const canSave = dirty && !over && (phase === 'ready' || phase === 'saveFailed')
  const error = phase === 'conflict' || phase === 'loadFailed' || phase === 'saveFailed'
  const labelHandlers = {
    onChange: (event) => { edit(event.target.value) },
    onKeyDown: (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        if (canSave && !event.nativeEvent.isComposing) void save()
      }
    },
  } satisfies React.ComponentProps<typeof UiTextarea>
  return (
    <section className="flex min-w-0 flex-col gap-6">
      <h2 className="m-0 text-2xl font-normal leading-8 text-foreground">{t('personalization.nav')}</h2>
      <div className="flex min-w-0 flex-col gap-4">
        <p className="m-0 text-sm leading-6 text-muted-foreground">{t('personalization.description')}</p>
        <UiTextarea
          className="box-border min-h-64 w-full resize-none px-2 py-2 leading-6 disabled:opacity-50"
          aria-label={t('personalization.label')} aria-describedby={hint} aria-invalid={over}
          placeholder={t('personalization.placeholder')} spellCheck={false}
          disabled={loading || phase === 'loadFailed'} readOnly={phase === 'saving'}
          value={draft} {...labelHandlers}
        />
        <div id={hint} className="flex items-start justify-between gap-3 text-xs leading-5 text-muted-foreground">
          <div aria-live="polite">
            {error && <span role="alert" className="text-destructive">{t(`personalization.${phase}`)}</span>}
            {!error && over && <span role="alert" className="text-destructive">{t('personalization.over')}</span>}
            {phase === 'saved' && t('personalization.saved')}
            {!error && dirty && !over && t('personalization.unsaved')}
            {loading && t('personalization.loading')}
          </div>
          {maxBytes > 0 && <span className="shrink-0 tabular-nums">{Math.ceil(used / 1024)} KB / {maxBytes / 1024} KB</span>}
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          {phase === 'loadFailed'
            ? <UiButton type="button" variant="outline" onClick={handleReset}>{t('personalization.retry')}</UiButton>
            : <>
              <UiButton type="button" size="sm" className="py-0" disabled={!canSave}
                onClick={handleSave}>{t('personalization.save')}</UiButton>
              <UiButton type="button" variant="ghost" size="sm" className="py-0" disabled={busy || (!dirty && phase !== 'conflict')}
                onClick={handleReset}>{t('personalization.cancel')}</UiButton>
            </>}
        </div>
      </div>
    </section>
  )
}
