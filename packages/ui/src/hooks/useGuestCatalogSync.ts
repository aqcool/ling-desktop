
import React from 'react';

import { loadGuestCatalog, reloadGuestCatalog } from '@/lib/guests/load-catalog';
import { subscribeLingEvents } from '@/lib/lingEvents';

export const useGuestCatalogSync = (): void => {
  React.useEffect(() => subscribeLingEvents((event) => {
    if (event.type === 'guests-changed') void reloadGuestCatalog();
    else if (event.type === 'event-stream-ready') void loadGuestCatalog();
  }), []);
};
