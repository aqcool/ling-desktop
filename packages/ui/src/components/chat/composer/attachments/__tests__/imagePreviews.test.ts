import { describe, expect, test } from 'bun:test';
import { history, undo } from '@codemirror/commands';
import { EditorState, type Transaction } from '@codemirror/state';
import { attachmentsCitedIn } from '@/lib/attachmentIdentity';
import { orderCitedImages } from '../../../attachmentCitations';
import { citedImages, removeImageCitations } from '../imagePreviews';

const first = { filename: 'First.png', mimeType: 'image/png', dataUrl: 'data:image/png;base64,YQ==' };
const second = { ...first, filename: 'second.png' };

describe('composer image previews', () => {
    test('orders the outbound images by first citation without moving documents or duplicating repeated images', () => {
        const note = { filename: 'notes.txt', mimeType: 'text/plain', dataUrl: 'data:text/plain,hi' };
        const screenshot = { ...first, filename: 'annotation.png' };
        const files = [screenshot, note, first, second];
        const text = '[First.png](path) [second.png] [notes.txt] [FIRST.png] [second.png]';
        const sent = orderCitedImages(files, text, (file) => file.mimeType.startsWith('image/') ? file.filename : undefined);
        expect(sent).toEqual([second, note, first, screenshot]);
        expect(citedImages(text, files)).toEqual([second, first]);
        expect(files).toEqual([screenshot, note, first, second]);
    });

    test('numbers only embedded images, once each in citation order, even when the same pixels were attached twice', () => {
        const files = [
            first, second,
            { ...first, filename: 'other.png' },
            { ...first, filename: 'path.png' },
            { ...first, filename: 'remote.png', dataUrl: 'https://example.com/remote.png' },
            { filename: 'note.txt', mimeType: 'text/plain', dataUrl: 'data:text/plain,hi' },
        ];
        const text = '[second.png] [note.txt] [FIRST.png] [second.png] [remote.png] [path.png](/path.png)';
        expect(citedImages(text, files)).toEqual([second, first]);
        expect(citedImages('[First.png] [second.png]', files)).toEqual([first, second]);
        expect(citedImages('no references', files)).toEqual([]);
    });

    test('removing a preview after a paste removes all its references from the send and undoes separately', () => {
        const files = [first, second];
        const prompt = '[First.png] compare [second.png] with [FIRST.png]';
        let state = EditorState.create({ extensions: history() });
        const dispatch = (transaction: Transaction) => { state = transaction.state; };
        dispatch(state.update({ changes: { from: 0, insert: prompt }, userEvent: 'input.paste' }));
        expect(removeImageCitations(first.filename)({ state, dispatch })).toBe(true);
        expect(state.doc.toString()).toBe('compare [second.png] with ');
        expect(attachmentsCitedIn(state.doc.toString(), files)).toEqual([second]);
        expect(citedImages(state.doc.toString(), files)).toEqual([second]);
        expect(undo({ state, dispatch })).toBe(true);
        expect(state.doc.toString()).toBe(prompt);
        expect(citedImages(state.doc.toString(), files)).toEqual(files);
    });
});
