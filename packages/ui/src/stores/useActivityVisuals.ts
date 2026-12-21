import { z } from 'zod';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { getSafeStorage } from './utils/safeStorage';

export const palettes = ['gemini', 'aurora', 'rainbow', 'neon', 'accent'] as const;
export type Palette = typeof palettes[number];
export const rowStyles = ['sweep', 'inner', 'outer'] as const;
const speed = z.number().min(0.25).max(2).catch(1);
const glow = z.number().min(0).max(1).catch(0.5);
const enabled = z.boolean().catch(true);

const schema = z.object({
  sidebar: enabled,
  rowStyle: z.enum(rowStyles).catch('sweep'),
  rowPalette: z.enum(['sync', ...palettes]).catch('sync'),
  rowSpeed: speed,
  rowGlow: glow,
  orb: enabled,
  orbPalette: z.enum(['theme', ...palettes]).catch('theme'),
  orbSpeed: speed,
  composer: enabled,
  palette: z.enum(palettes).catch('gemini'),
  speed,
  thickness: z.number().min(0.5).max(2).catch(1),
  glow,
});
export type ActivityVisuals = z.infer<typeof schema>;
export const defaultVisuals = schema.parse({});
const key = 'ling-activity-visuals';

export const useActivityVisuals = create<ActivityVisuals>()(persist(() => defaultVisuals, {
  name: key,
  storage: createJSONStorage(getSafeStorage),
  merge: (stored) => schema.safeParse(stored).data ?? defaultVisuals,
}));

if (typeof window !== 'undefined') {
  const sync = (event: StorageEvent) => {
    if (event.key === key || event.key === null) void useActivityVisuals.persist?.rehydrate();
  };
  window.addEventListener('storage', sync);
  if (import.meta.hot) import.meta.hot.dispose(() => window.removeEventListener('storage', sync));
}
