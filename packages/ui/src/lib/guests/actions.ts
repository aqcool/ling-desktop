import {
  GUEST_ITEM_MESSAGE_TEXT_MAX,
  type GuestActionContribution,
  type GuestActionRole,
  type GuestItemRole,
  type GuestMessageItem,
  type GuestSessionItem,
  type GuestSessionItemMessage,
} from '@ling/sdk';

import type { IconName } from '@/components/icon/icons';
import { formatMessageRecordText, type SessionMessageRecord } from '@/lib/exportSession';
import { readContextPart } from '@/lib/messages/contextParts';
import { formatContextMessage } from '@/lib/messages/messageMarkdown';
import { hasParts } from '@/lib/opencode/model';

import { withSessionMessages } from './session-item';
import { isGuestActive } from './capabilities.ts';
import { guestPackageIconSrc, resolveGuestIconName } from './icon.ts';
import type { InstalledGuest } from './types.ts';

export type GuestActionEntry = {
  nodeId?: string;
  guest: InstalledGuest;
  action: GuestActionContribution;
  icon: IconName;
  iconSrc?: string;
};

export const guestActionEntries = (
  guests: readonly InstalledGuest[],
  authenticatedAsset: (path: string) => string,
): GuestActionEntry[] => {
  const entries: GuestActionEntry[] = [];
  for (const guest of guests) {
    if (!isGuestActive(guest) || (!guest.entry && !guest.backgroundEntry) || !guest.actions?.length) continue;
    for (const action of guest.actions) {
      if (action.mode !== 'background' && !guest.entry) continue;
      const icon = action.icon ?? guest.icon;
      entries.push({
        guest,
        action,
        icon: resolveGuestIconName(icon),
        iconSrc: guestPackageIconSrc(guest.id, icon, authenticatedAsset),
      });
    }
  }
  return entries;
};

export const guestMessageActionsFor = (
  entries: readonly GuestActionEntry[],
  role: GuestActionRole,
): GuestActionEntry[] => entries.filter((entry) => (
  entry.action.where === 'message' && (entry.action.roles?.includes(role) ?? true)
));

export const guestSessionActions = (
  entries: readonly GuestActionEntry[],
  isCurrentSession = true,
): GuestActionEntry[] => entries.filter((entry) => entry.action.where === 'session' && (!entry.nodeId || isCurrentSession));

export const guestActionsWhere = (
  entries: readonly GuestActionEntry[],
  where: 'selection' | 'file' | 'diff',
): GuestActionEntry[] => entries.filter((entry) => entry.action.where === where);

export const guestActionWantsMessages = (action: GuestActionContribution): boolean => (
  action.payload?.includes('messages') ?? false
);

const recordRole = (record: SessionMessageRecord): GuestItemRole => (
  record.info.role === 'assistant' ? 'assistant' : 'user'
);

const recordText = (record: SessionMessageRecord): string => {
  if (record.info.role === 'synthetic') {
    return readContextPart(record.info) ? formatContextMessage(record.info).trim() : '';
  }
  if (!hasParts(record.info)) return '';
  return formatMessageRecordText(record);
};

type SessionRef = {
  sessionId: string;
  sessionTitle: string | null | undefined;
  directory: string | null | undefined;
};

export const buildGuestMessageItem = (
  action: string,
  session: SessionRef,
  record: SessionMessageRecord,
): GuestMessageItem => ({
  kind: 'message',
  action,
  sessionId: session.sessionId,
  sessionTitle: session.sessionTitle?.trim() || session.sessionId,
  directory: session.directory ?? null,
  messageId: record.info.id,
  role: recordRole(record),
  text: recordText(record).slice(0, GUEST_ITEM_MESSAGE_TEXT_MAX),
});

const toSessionItemMessage = (record: SessionMessageRecord): GuestSessionItemMessage | null => {
  const text = recordText(record);
  if (!text) return null;
  return {
    id: record.info.id,
    role: recordRole(record),
    text: text.slice(0, GUEST_ITEM_MESSAGE_TEXT_MAX),
    createdAt: record.info.time?.created ?? 0,
  };
};

export const buildGuestSessionItem = (
  action: string,
  session: SessionRef,
  records?: readonly SessionMessageRecord[],
): GuestSessionItem => {
  const item: GuestSessionItem = {
    kind: 'session',
    action,
    sessionId: session.sessionId,
    sessionTitle: session.sessionTitle?.trim() || session.sessionId,
    directory: session.directory ?? null,
  };
  if (!records) return item;

  const messages: GuestSessionItemMessage[] = [];
  for (const record of records) {
    const message = toSessionItemMessage(record);
    if (message) messages.push(message);
  }
  return withSessionMessages(item, messages);
};
