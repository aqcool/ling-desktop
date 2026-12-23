import React from 'react';
import { useGuestsHere } from './machine-scope-context.ts';
import { useGuestsStore } from './store.ts';
import { matchGuestToolRule, rulesForCatalog, type GuestToolRule } from './tool-cards';
export * from './tool-cards';

export const resolveGuestToolPresentation = (fullToolName: string | undefined | null): GuestToolRule | null => {
  if (!fullToolName) return null;
  const rules = rulesForCatalog(useGuestsStore.getState().guests);
  return rules.length === 0 ? null : matchGuestToolRule(rules, fullToolName);
};

export const useGuestToolPresentation = (fullToolName: string | undefined | null): GuestToolRule | null => {
  const guests = useGuestsHere();
  return React.useMemo(() => {
    if (!fullToolName) return null;
    const rules = rulesForCatalog(guests);
    return rules.length === 0 ? null : matchGuestToolRule(rules, fullToolName);
  }, [guests, fullToolName]);
};
