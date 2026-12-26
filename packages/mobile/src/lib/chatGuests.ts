import { createContext, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { uuid } from 'expo';
import { LING_SDK_CHANNEL, LING_SDK_API_VERSION, type GuestItem, type HostMessage, type StartSessionRequest } from '@ling/sdk';
import type { NativeHost, HostSession } from '../../../ui/src/lib/opencode/native-host';
import type { ChatGuest } from '../../../ui/src/lib/opencode/native-guests';
import {
  collectExtensionBlocks,
  NO_EXTENSION_BLOCKS,
  type ExtensionBlocks,
} from '../../../ui/src/components/chat/uiBlocks/catalog';

type Request = Extract<HostMessage, { type: 'resolve' | 'action' }>;
export type GuestPanel = {
  guest: ChatGuest;
  entry: string;
  request?: Request;
  item?: GuestItem;
  status?: boolean;
  draft?: string;
};
type Scope = {
  compose?: (text: string, append: boolean) => void;
  navigate?: (target: HostSession, message?: string) => void;
  workflow?: (id: string) => void;
  start?: (guest: ChatGuest, issue: StartSessionRequest, navigate: boolean, signal: AbortSignal) => Promise<unknown>;
  prompt?: (session: HostSession, text: string, send: boolean, signal: AbortSignal) => Promise<{ sent: string }>;
  guests: ChatGuest[];
  blocks: ExtensionBlocks;
  open: (panel: GuestPanel) => void;
  active?: boolean;
};
export const GuestScope = createContext<Scope>({ guests: [], blocks: NO_EXTENSION_BLOCKS, open: () => {} });
export const requestId = () => ({ channel: LING_SDK_CHANNEL, v: LING_SDK_API_VERSION, id: uuid.v4() } as const);

export function useChatGuests(api: NativeHost, directory: string, enabled: boolean) {
  const [guests, set] = useState<ChatGuest[]>([]);
  const [failed, fail] = useState(false);
  const [revision, reload] = useState(0);
  const [panel, open] = useState<GuestPanel>();
  useEffect(() => {
    if (!enabled) return;
    const unsubscribe = api.settings.onExtensionsChanged(() => {
      open(undefined);
      set([]);
      reload((n) => n + 1);
    });
    const ctrl = new AbortController();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') reload((n) => n + 1);
      else open(undefined);
    });
    void api.guests.list(directory, ctrl.signal).then(
      (rows) => {
        if (!ctrl.signal.aborted) {
          set(rows);
          fail(false);
        }
      },
      () => {
        if (!ctrl.signal.aborted) {
          set([]);
          fail(true);
        }
      }
    );
    return () => {
      unsubscribe();
      sub.remove();
      ctrl.abort();
    };
  }, [api, directory, enabled, revision]);
  return { guests, failed, panel, open, retry: () => reload((n) => n + 1) };
}
export const blocksOf = (guests: ChatGuest[]) =>
  collectExtensionBlocks(guests.flatMap((g) => (g.blocks ?? []).map((block) => ({ ...block, guestId: g.id }))));
