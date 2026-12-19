/** Live terminal names in docked and floating tab chrome. */
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { UiInput, IconApiOutlineRegular, Tag } from '@deepseek-ai/dsh-client-ui-components/client'
import type { TerminalInjected } from './face.ts'
import type {} from './locales.ts'

/**
 * Render the terminal name, editable in place on double-click.
 * @param props - sidebar occurrence, terminal model and localized copy.
 * @returns the terminal icon and current name or its editor.
 */
export function TerminalTitle({ useTabInfo, useTerminal, view, t }: PropsRuntime<'sidebar.right.pane.tab.title'> & PropsLocale<'sidebarTerminal'> & InjectFace<TerminalInjected>): ReactNode {
  const { tab } = useTabInfo()
  const title = useTerminal(tab.id, state => state?.info?.title ?? state?.title) ?? tab.title
  const agentControl = useTerminal(tab.id, state => state?.info?.origin === 'agent' && state.info.control === 'agent')
  const sandboxMode = useTerminal(tab.id, state => state?.info?.origin === 'agent' ? state.info.sandboxMode : undefined)
  const sandboxHint = sandboxMode === 'read-only' ? t('badge.readOnlyHint') : sandboxMode === 'workspace-write' ? t('badge.workspaceWriteHint') : undefined
  const [editing, setEditing] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const label = useRef<HTMLSpanElement>(null)
  const cancelled = useRef(false)
  useLayoutEffect(() => {
    if (editing) return
    // Dockkit captures the pointer on its drag handle, which receives the double-click.
    const chip = label.current?.closest('[data-dockkit-tab], [data-dockkit-float-grip]')
    const rename = (event: Event): void => {
      event.stopPropagation()
      cancelled.current = false
      setEditing(true)
    }
    chip?.addEventListener('dblclick', rename)
    return () => { chip?.removeEventListener('dblclick', rename) }
  }, [editing])
  useLayoutEffect(() => {
    if (!editing) return
    input.current?.focus()
    input.current?.select()
  }, [editing])
  const renameHandlers = {
    onPointerDown: (event) => { event.stopPropagation() },
    onClick: (event) => { event.stopPropagation() },
    onDoubleClick: (event) => { event.stopPropagation() },
    onBlur: (event) => {
      setEditing(false)
      const next = event.currentTarget.value.trim()
      if (!cancelled.current && next !== '' && next !== title) void view(tab.id).rename(next)
    },
    onKeyDown: (event) => {
      event.stopPropagation()
      // oxlint-disable-next-line typescript/no-deprecated -- Some IMEs report composition only through keyCode 229.
      if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return
      if (event.key === 'Escape') {
        cancelled.current = true
        event.currentTarget.blur()
      } else if (event.key === 'Enter') event.currentTarget.blur()
    },
  } satisfies React.ComponentProps<typeof UiInput>
  return <>
    <IconApiOutlineRegular size={16} />
    {/* The badge precedes the name so it remains visible when the title truncates. One badge at a time:
        Agent control first, then the sandbox of a taken-over terminal. */}
    {agentControl
      ? <span className="inline-flex flex-none" title={sandboxHint === undefined ? t('badge.agentHint') : `${t('badge.agentHint')} ${sandboxHint}`}>
        <Tag tone="info">{t('badge.agent')}</Tag>
      </span>
      : sandboxHint !== undefined && <span className="inline-flex flex-none" title={sandboxHint}><Tag tone="neutral">{t('badge.sandbox')}</Tag></span>}
    {editing ? <UiInput ref={input} className="h-6 w-[120px] min-w-0 max-w-full px-1 text-xs" defaultValue={title} maxLength={120} aria-label={t('rename')}
      {...renameHandlers} />
      : <span ref={label} className="min-w-0 truncate">{title}</span>}
  </>
}
