import { matchesFileEditorPattern, type FileEditorContribution } from '@ling/sdk';
import { isGuestActive } from './capabilities';
import type { InstalledGuest } from './types';

export type GuestFileEditorMatch = {
  guestId: string;
  editor: FileEditorContribution;
};

const fileNameOf = (filePath: string): string => filePath.slice(filePath.replace(/\\/g, '/').lastIndexOf('/') + 1);

export const findGuestFileEditor = (
  guests: readonly InstalledGuest[],
  filePath: string,
): GuestFileEditorMatch | null => {
  const fileName = fileNameOf(filePath);
  if (!fileName) return null;
  for (const guest of guests) {
    if (!guest.fileEditors?.length || !isGuestActive(guest)) continue;
    for (const editor of guest.fileEditors) {
      if (editor.match.some((pattern) => matchesFileEditorPattern(fileName, pattern))) {
        return { guestId: guest.id, editor };
      }
    }
  }
  return null;
};
