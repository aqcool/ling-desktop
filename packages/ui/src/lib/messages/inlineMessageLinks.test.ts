import { describe, expect, test } from 'bun:test';

import { buildAttachmentHref, parseAttachmentHref } from './inlineMessageLinks';

describe('attachment citation links', () => {
    test('preserves image indexes alongside the original filename and icon', () => {
        const link = { filename: 'photo:2.png', iconId: 'png', imageIndex: 12, openable: true };
        expect(parseAttachmentHref(buildAttachmentHref(link))).toEqual(link);
        expect(parseAttachmentHref('#ling-attachment:12:old.png')).toEqual({ filename: 'old.png', iconId: '12' });
    });

    test('round-trip names that would otherwise break a Markdown link target', () => {
        const link = { filename: "shot (2x)'s copy.png", iconId: 'png' };
        const href = buildAttachmentHref(link);

        expect(/[()' ]/.test(href)).toBe(false);
        expect(parseAttachmentHref(href)).toEqual(link);
    });

    test('round-trip an openable citation under its own prefix', () => {
        const link = { filename: 'notes:v2.txt', iconId: 'txt', openable: true };
        const href = buildAttachmentHref(link);

        expect(href.startsWith('#ling-attachment-open:')).toBe(true);
        expect(parseAttachmentHref(href)).toEqual(link);
        expect(parseAttachmentHref(buildAttachmentHref({ ...link, openable: false }))?.openable).toBeUndefined();
    });

    test('rejects other links and malformed attachment links', () => {
        expect(parseAttachmentHref('#ling-skill:review')).toBeNull();
        expect(parseAttachmentHref('#ling-attachment:png')).toBeNull();
        expect(parseAttachmentHref('#ling-attachment:png:%E0%A4%A')).toBeNull();
    });
});
