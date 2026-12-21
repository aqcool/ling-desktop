import { z } from 'zod';
import { LING_SDK_API_VERSION, LING_SDK_CHANNEL } from './api-version.ts';

export const envelope = {
  channel: z.literal(LING_SDK_CHANNEL),
  v: z.literal(LING_SDK_API_VERSION),
};
