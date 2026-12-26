import { expect, test } from 'bun:test';
import { trimDraftUsage } from './windowAttachmentDrafts';

const now = 1_800_000_000_000;
const mib = 1024 * 1024;

test('an oversized draft does not evict other recoverable images', () => {
    const small = { key: 'small', bytes: mib, savedAt: now - 1 };
    const big = { key: 'big', bytes: 127 * mib, savedAt: now - 2 };
    const result = trimDraftUsage([
        { key: 'old', bytes: mib, savedAt: now - 3 },
        { key: 'huge', bytes: 129 * mib, savedAt: now },
        small, big,
    ], now);
    expect(result.keep).toEqual([small, big]);
    expect(result.drop).toEqual(['huge', 'old']);
});

test('the draft cache expires after seven days and keeps the 50 most recent drafts', () => {
    const rows = Array.from({ length: 51 }, (_, i) => ({ key: String(i), bytes: 1, savedAt: now - i }));
    expect(trimDraftUsage(rows, now).drop).toEqual(['50']);
    expect(trimDraftUsage(rows, now + 7 * 86400000).keep).toEqual([rows[0]]);
    expect(trimDraftUsage(rows, now + 7 * 86400000 + 1).keep).toEqual([]);
});
