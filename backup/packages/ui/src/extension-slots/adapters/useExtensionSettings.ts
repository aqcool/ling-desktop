import { useMemo } from "react";
import { findStaticView } from "@ling/shared/extension-host";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import { resolveLocalizedText, selectSlotEntries } from "@/extension-slots/domain/slotSelectors.js";
import { useExtensionSlotsState, useExtensionsService } from "./useExtensionSlots.js";

export function useExtensionSettings() {
  const service = useExtensionsService();
  const { locale } = useLingIntl();
  const { table, snapshot, status } = useExtensionSlotsState(service, (state) => ({
    table: state.table,
    snapshot: state.snapshot,
    status: state.status,
  }));
  return useMemo(
    () =>
      selectSlotEntries({ table, snapshot, status }, "settings.page", {
        workspace: null,
        sessionId: null,
      }).flatMap(({ item, pluginName }) => {
        const view = findStaticView(table, item.target.id);
        if (view?.scope !== "app") return [];
        return [
          {
            id: item.id,
            pluginId: item.pluginId,
            viewId: view.id,
            icon: item.icon ?? view.icon,
            label: resolveLocalizedText(item.title ?? view.title, locale) || pluginName,
          },
        ];
      }),
    [table, snapshot, status, locale],
  );
}
