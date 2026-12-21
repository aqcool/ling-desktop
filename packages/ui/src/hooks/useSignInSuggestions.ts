import React from 'react';

import { fetchSignInSuggestions, type SignInSuggestion } from '@/lib/account/signIns';
import { subscribeLingEvents } from '@/lib/lingEvents';

export const useSignInSuggestions = () => {
  const [logins, setLogins] = React.useState<SignInSuggestion[]>([]);
  const latest = React.useRef(0);

  const refresh = React.useCallback(() => {
    const request = ++latest.current;
    void fetchSignInSuggestions().then((next) => {
      if (request === latest.current) setLogins(next ?? []);
    });
  }, []);

  React.useEffect(() => {
    refresh();
    const unsubscribe = subscribeLingEvents((event) => {
      if ((event.type === 'account-sync-changed' && event.status.state !== 'syncing') || event.type === 'event-stream-ready') refresh();
    });
    return () => {
      latest.current += 1;
      unsubscribe();
    };
  }, [refresh]);

  return { logins, refresh };
};
