import { z } from 'zod';
import type { Metadata } from '@/lib/opencode/model';

const lingSchema = z.object({ ling: z.record(z.string(), z.json()) });

const workTitleSchema = z.object({ title: z.string().trim().min(1) });
const userWorkTitleSchema = workTitleSchema.extend({ by: z.literal('user') });

export function carriedWorkTitleOwner(metadata: Metadata | undefined): 'user' | 'agent' {
  const value = userWorkTitleSchema.safeParse(lingSchema.safeParse(metadata).data?.ling.workTitle);
  return value.success ? 'user' : 'agent';
}

export function withUserWorkTitle(metadata: Metadata, title: string): Metadata {
  const namespace = lingSchema.safeParse(metadata).data?.ling ?? {};
  return { ...metadata, ling: { ...namespace, workTitle: { title, by: 'user' } } };
}
