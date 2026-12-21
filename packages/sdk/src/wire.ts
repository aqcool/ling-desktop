import type { LING_SDK_API_VERSION, LING_SDK_CHANNEL } from './api-version.ts';

export type Envelope = {
  channel: typeof LING_SDK_CHANNEL;
  v: typeof LING_SDK_API_VERSION;
};

export type GuestCall<Type extends string, Payload = never> = Envelope & { type: Type; id: string } & (
  [Payload] extends [never] ? object : { payload: Payload }
);
