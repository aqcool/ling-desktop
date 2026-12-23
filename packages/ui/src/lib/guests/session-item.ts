import { GUEST_ITEM_SESSION_MAX, type GuestSessionItem, type GuestSessionItemMessage } from '@ling/sdk';

export function withSessionMessages(source: GuestSessionItem, messages: GuestSessionItemMessage[]): GuestSessionItem {
  const item = {...source};
  const frame = JSON.stringify({ ...item, messages: [], truncated: true }).length;
  const sizes = messages.map((message) => JSON.stringify(message).length);
  let total = sizes.reduce((sum, size) => sum + size, 0) + Math.max(0, messages.length - 1);
  let dropped = 0;
  while (messages.length - dropped > 0 && frame + total > GUEST_ITEM_SESSION_MAX) {
    total -= sizes[dropped] + (messages.length - dropped > 1 ? 1 : 0);
    dropped += 1;
  }
  item.messages = dropped > 0 ? messages.slice(dropped) : messages;
  if (dropped > 0) item.truncated = true;
  return item;
}
