import { z } from 'zod';
import { canUseElectronDesktopIPC, isDesktopLocalOriginActive } from './desktop';
import { invokeDesktopCommand } from './desktopNative';

const bytes = z.number().nonnegative().nullable();
const storage = z.object({
  directory: z.string(), version: z.string(), packaged: z.boolean(),
  shared: z.boolean(), canSwitch: z.boolean(), peer: z.boolean(), next: z.string().nullable(),
  restore: z.string().nullable(), backups: z.array(z.string()),
  settings: bytes, cache: bytes, database: bytes, attachments: bytes,
});

export type DesktopData = z.infer<typeof storage>;
export type StorageAction = 'inspect' | 'backup' | 'restore' | 'cancel' | 'open' | 'clear' | 'copy' | 'shared' | 'separate';

export async function runStorageAction(action: StorageAction, id?: string) {
  if (!canUseElectronDesktopIPC() || !isDesktopLocalOriginActive()) throw new Error('Local desktop only');
  return storage.parse(await invokeDesktopCommand('desktop_data', { action, id }));
}
