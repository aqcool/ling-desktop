import { isFilePathWithinDirectory } from '../path-utils';
import { normalizePath } from '../pathNormalization';
import type { InstalledGuest } from './types';

const isInside = (path: string, folder: string): boolean => (
  isFilePathWithinDirectory(path, folder) || (folder.endsWith('/') && path.toLowerCase().startsWith(folder.toLowerCase()))
);

export const guestInLocalFolders = (guest: InstalledGuest, own: readonly string[]): boolean => {
  if (!guest.folders?.length) return true;
  return guest.folders.some((raw) => {
    const folder = normalizePath(raw);
    return folder !== null && own.some((path) => isInside(path, folder));
  });
};
