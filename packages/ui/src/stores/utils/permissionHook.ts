import { z } from 'zod';

export const statusSchema = z.object({
  delivery: z.enum(['file', 'restart', 'none', 'remote']),
  inGlobalConfig: z.boolean(),
  bridgeActive: z.boolean(),
  loadedInDirectory: z.boolean().nullable().optional(),
});

type PluginStatus = z.infer<typeof statusSchema>;

export type PermissionModesLock = 'pluginMissing' | 'remoteOpenCode';

export const permissionModesLockOf = ({ delivery, inGlobalConfig, loadedInDirectory }: PluginStatus): PermissionModesLock | null => {
  if (delivery === 'file' || delivery === 'restart') return null;
  if (delivery === 'remote') return 'remoteOpenCode';
  const loaded = loadedInDirectory === true || loadedInDirectory === false ? loadedInDirectory : inGlobalConfig;
  return loaded ? null : 'pluginMissing';
};
