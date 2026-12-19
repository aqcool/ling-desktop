/** Create a plugin through the existing Creator flow from the Add plugin menu. */
import { useCallback, useEffect } from 'react'
import type { SnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import {
  IconAgentPresetOutlineRegular,
  DropdownMenuItem,
} from '@deepseek-ai/dsh-client-ui-components/client'
import type { AgentPresetSettingsState } from './settings-store.ts'

/** Roster and navigation supplied by the preset plugin. */
export interface CreatePluginMenuItemInjected {
  hooks: {
    agentPresets: SnapshotStore<AgentPresetSettingsState>
  }
  load: () => Promise<void>
  startCreatorDraft: () => void
}

type CreatePluginMenuItemProps = PropsRuntime<'plugins.add.actions'>
  & PropsLocale<'settings.agentPreset'> & InjectFace<CreatePluginMenuItemInjected>

/**
 * Close the Add plugin menu before opening Creator without sending a message.
 * @param props - locale, roster, dismissal and navigation callbacks.
 * @returns a stable menu item that explains why Creator is unavailable.
 */
export function CreatePluginMenuItem({
  t, useAgentPresets, load, onDismiss, startCreatorDraft,
}: CreatePluginMenuItemProps) {
  const roster = useAgentPresets(state => state)
  const enabled = roster.status === 'ready' && roster.options.some(option => option.id === 'cordis')
  useEffect(() => { void load() }, [load])

  let description = t('createPluginDescription')
  if (roster.status === 'idle' || roster.status === 'loading') description = t('createPluginChecking')
  else if (roster.status === 'error' || roster.status === 'unavailable') description = t('createPluginUnavailable')
  else if (!enabled) description = t('createPluginMissing')
  const onSelect = useCallback((): void => {
    onDismiss()
    startCreatorDraft()
  }, [onDismiss, startCreatorDraft])

  return (
    <DropdownMenuItem disabled={!enabled} onSelect={onSelect}>{<IconAgentPresetOutlineRegular size={14} />}
      <span className="flex flex-col gap-0.5 min-w-0 whitespace-normal">
        <span>{t('createPlugin')}</span>
        <span className="line-clamp-2 max-h-9 overflow-hidden [overflow-wrap:anywhere] text-muted-foreground text-xs leading-4.5" title={description}>{description}</span>
      </span>
    </DropdownMenuItem>
  )
}
