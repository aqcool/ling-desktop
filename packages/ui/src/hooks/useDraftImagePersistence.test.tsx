import { expect, spyOn, test } from 'bun:test';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Window } from 'happy-dom';
import type { AttachedFile } from '@/stores/types/sessionTypes';
import * as journal from '@/sync/attachmentDraftJournal';
import { useDraftImagePersistence } from './useDraftImagePersistence';

const Probe = ({ draft, images }: { draft: string; images: AttachedFile[] }) => {
    useDraftImagePersistence(draft, images, false);
    return null;
};

test('restoring images does not refresh their expiry, but removal and undo update the same draft', async () => {
    const browser = new Window();
    const previous = { window: globalThis.window, document: globalThis.document };
    Object.assign(globalThis, { window: browser, document: browser.document, IS_REACT_ACT_ENVIRONMENT: true });
    const root = createRoot(document.createElement('div'));
    const record = spyOn(journal, 'recordAttachmentChanges').mockImplementation(() => {});
    const image: AttachedFile = {
        id: 'one', filename: 'one.png', file: new File(['x'], 'one.png'), dataUrl: 'data:image/png;base64,eA==',
        source: 'local', mimeType: 'image/png', size: 1,
    };
    const show = (draft: string, images: AttachedFile[]) => act(async () => root.render(<Probe draft={draft} images={images} />));
    try {
        await show('first', []);
        await show('first', [image]);
        await show('second', []);
        await show('first', [image]);
        expect(record).not.toHaveBeenCalled();
        await show('first', []);
        await show('first', [image]);
        expect(record.mock.calls).toEqual([['first', [image], []], ['first', [], [image]]]);
    } finally {
        record.mockRestore();
        await act(async () => root.unmount());
        Object.assign(globalThis, previous);
        await browser.happyDOM.close();
    }
});
