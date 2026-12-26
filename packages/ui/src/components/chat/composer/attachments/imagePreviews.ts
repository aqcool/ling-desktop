import { isolateHistory } from '@codemirror/commands';
import type { StateCommand } from '@codemirror/state';
import { findAttachmentCitationRanges } from '../../attachmentCitations';

type ImageFile = { filename: string; mimeType: string; dataUrl: string };

export function citedImages(text: string, files: readonly ImageFile[]): ImageFile[] {
    if (!files.length || !text.includes('[')) return [];
    const byName = new Map<string, ImageFile>();
    for (const file of files) {
        if (file.mimeType.startsWith('image/') && file.dataUrl.startsWith('data:image/')) {
            byName.set(file.filename.trim().toLowerCase(), file);
        }
    }
    const images: ImageFile[] = [];
    for (const { start, end } of findAttachmentCitationRanges(text, [...byName.keys()])) {
        const key = text.slice(start + 1, end - 1).trim().toLowerCase();
        const file = byName.get(key);
        if (!file) continue;
        images.push(file);
        byName.delete(key);
    }
    return images;
}

export const removeImageCitations = (filename: string): StateCommand => ({ state, dispatch }) => {
    const text = state.doc.toString();
    const changes = findAttachmentCitationRanges(text, [filename]).map(({ start, end }) => ({
        from: start,
        to: text[end] === ' ' && (start === 0 || text[start - 1] === ' ') ? end + 1 : end,
    }));
    if (!changes.length) return false;
    dispatch(state.update({ changes, userEvent: 'delete', annotations: isolateHistory.of('full') }));
    return true;
};
