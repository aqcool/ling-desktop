import { isElectronShell } from '@/lib/desktop';
import type { AttachedFile } from '@/stores/types/sessionTypes';
import { saveWindowAttachmentDrafts, type WindowAttachmentEdit } from './windowAttachmentDrafts';

const edits = new Map<string, WindowAttachmentEdit>();
let scheduled = false;
let writing: Promise<void> | undefined;

function schedule(key: string, edit: WindowAttachmentEdit) {
    if (!('indexedDB' in globalThis)) return;
    edits.set(key, edit);
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
        scheduled = false;
        void flushAttachmentDrafts().catch(() => undefined);
    });
}

export function clearAttachmentDraft(key: string) {
    schedule(key, { clear: true, files: new Map() });
}

const persistable = (file: AttachedFile) => isElectronShell()
    || (file.source === 'local' && file.mimeType.startsWith('image/') && file.dataUrl.startsWith('data:image/'));

export function recordAttachmentChanges(key: string, before: readonly AttachedFile[], after: readonly AttachedFile[]) {
    if (before === after || !('indexedDB' in globalThis)) return;
    const oldFiles = new Map(before.filter(persistable).map((file) => [file.id, file]));
    const changes = new Map(edits.get(key)?.files);
    for (const file of after) {
        if (!persistable(file)) continue;
        if (oldFiles.get(file.id) !== file) changes.set(file.id, file);
        oldFiles.delete(file.id);
    }
    for (const id of oldFiles.keys()) changes.set(id, null);
    if (changes.size) schedule(key, { clear: edits.get(key)?.clear ?? false, files: changes });
}

export async function flushAttachmentDrafts(): Promise<void> {
    while (writing) await writing;
    if (!edits.size) return;
    const batch = new Map(edits);
    edits.clear();
    writing = saveWindowAttachmentDrafts(batch).catch((error) => {
        for (const [key, edit] of batch) {
            const newer = edits.get(key);
            if (!newer?.clear) edits.set(key, { clear: edit.clear, files: new Map([...edit.files, ...(newer?.files ?? [])]) });
        }
        throw error;
    }).finally(() => { writing = undefined; });
    await writing;
}
