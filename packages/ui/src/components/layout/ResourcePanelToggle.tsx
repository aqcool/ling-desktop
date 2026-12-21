import React from 'react';
import { Icon } from '@/components/icon/Icon';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useEffectiveDirectory } from '@/hooks/useEffectiveDirectory';
import { useGuestTabsInScope } from '@/hooks/useGuestSurfaces';
import { bringContextPanelBack, showContextPanelWindow } from '@/lib/contextWindow/owner';
import { useContextWindowStore } from '@/lib/contextWindow/store';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { getZoneView, railDockOf, resolveZoneActiveTab } from '@/lib/workspace/zones';
import { normalizeContextPanelDirectoryKey, useUIStore } from '@/stores/useUIStore';
import { DESKTOP_HEADER_QUIET_ICON_BUTTON_CLASS } from './headerIconButtonClass';
import { isZoneCoveredByPage, useRightSlotStore } from './rightSlot';

export const ResourcePanelToggle: React.FC = () => {
  const { t } = useI18n();
  const directory = useEffectiveDirectory();
  const key = directory ? normalizeContextPanelDirectoryKey(directory) : '';
  const detached = useContextWindowStore((state) => state.detached);
  const placement = useUIStore((state) => state.contextSurfaceZones);
  const panel = useGuestTabsInScope(useUIStore((state) => state.contextPanelByDirectory[key]));
  const zone = railDockOf(placement);
  const covered = useRightSlotStore((state) => isZoneCoveredByPage(zone, state.chatCovered));
  const tab = panel && resolveZoneActiveTab(panel, placement, zone);
  const open = Boolean(!covered && panel && tab && getZoneView(panel, zone).isOpen);
  const label = detached ? t('contextPanel.window.show') : t('header.actions.toggleRightSidebarAria');

  const toggle = () => {
    if (detached) return showContextPanelWindow();
    const state = useUIStore.getState();
    if (open) state.closeContextZone(key, zone);
    else if (tab) state.setActiveContextPanelTab(key, tab.id);
    else state.openContextPanelTab(key, { mode: 'launcher' }, { recordReturn: false });
  };

  return (
    <>
      {detached ? (
        <button type="button" className={DESKTOP_HEADER_QUIET_ICON_BUTTON_CLASS} onClick={bringContextPanelBack}
          title={t('contextPanel.window.returnHere')} aria-label={t('contextPanel.window.returnHere')}>
          <Icon name="picture-in-picture-2" className="size-4" />
        </button>
      ) : null}
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={label}
            aria-pressed={detached || open}
            disabled={!detached && (!key || covered)}
            onClick={toggle}
            className={cn(DESKTOP_HEADER_QUIET_ICON_BUTTON_CLASS,
              (detached || open) && 'oc-selected text-interactive-selection-foreground hover:text-interactive-selection-foreground')}
          >
            <Icon name={zone === 'bottom' ? 'layout-bottom' : 'layout-right'} className="size-4" />
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom">{label}</TooltipContent>
      </Tooltip>
    </>
  );
};
