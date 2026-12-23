import { describe, expect, it } from 'vitest';
import { fetchReleaseNotes, fetchUpdateNotes, renderUpdateNotes } from './update-notes.js';

const url = 'https://example.com/releases.json';

const compare = (a, b) => {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i += 1) if (pa[i] !== pb[i]) return pa[i] - pb[i];
  return 0;
};

const index = [
  { version: '1.2.3', date: '2026-03-03', title: 'Comments everywhere', intro: 'A short intro.', app: { new: ['**Comments:** on code.'], improvements: [], fixes: ['Chat: no freeze.'], misc: [] }, vscode: null },
  { version: '1.2.2', date: '2026-03-02', title: null, intro: null, app: { new: [], improvements: ['Faster.'], fixes: [], misc: [] }, vscode: null },
  { version: '1.2.1', date: '2026-03-01', title: 'Old', intro: null, app: { new: ['Older.'], improvements: [], fixes: [], misc: [] }, vscode: null },
];

describe('renderUpdateNotes', () => {
  it('renders the releases after the installed version up to the offered one, newest first', () => {
    expect(renderUpdateNotes(index, '1.2.1', '1.2.3', compare)).toBe(`## [1.2.3] - 2026-03-03

**Comments everywhere**

A short intro.

### New

- **Comments:** on code.

### Fixes

- Chat: no freeze.

## [1.2.2] - 2026-03-02

### Improvements

- Faster.`);
  });

  it('shows SDK notes between Fixes and Misc and omits an empty SDK group', () => {
    const withSdk = [{
      ...index[0],
      app: { ...index[0].app, sdk: ['Actions: background execution.'], misc: ['Packaging update.'] },
    }];
    expect(renderUpdateNotes(withSdk, '1.2.2', '1.2.3', compare)).toContain(`### Fixes

- Chat: no freeze.

### SDK

- Actions: background execution.

### Misc

- Packaging update.`);
    expect(renderUpdateNotes([{ ...index[0], app: { sdk: [] } }], '1.2.2', '1.2.3', compare)).not.toContain('### SDK');
  });

  it('returns null when nothing lies in the range or the payload is not an index', () => {
    expect(renderUpdateNotes(index, '1.2.3', '1.2.3', compare)).toBe(null);
    expect(renderUpdateNotes({ entries: [] }, '1.0.0', '9.9.9', compare)).toBe(null);
    expect(renderUpdateNotes([{ version: 'nope' }, { version: '1.2.2', date: '2026' }], '1.0.0', '9.9.9', compare)).toBe(null);
  });

  it('keeps text coercion and heterogeneous bullet items from JSON feeds', () => {
    expect(renderUpdateNotes([{
      version: ' 1.2.3 ',
      date: ' 2026-03-03 ',
      title: 42,
      intro: false,
      app: { new: [null, 7, false, { text: 'entry' }, ['nested']], fixes: 'ignored' },
    }], '1.2.2', '1.2.3', compare)).toBe(`## [1.2.3] - 2026-03-03

**42**

false

### New

- null
- 7
- false
- [object Object]
- nested`);
  });

  it('ignores primitive entries and non-object groups without rejecting the release', () => {
    expect(renderUpdateNotes([null, false, 3, 'entry', [], {
      version: '1.2.3', date: '2026-03-03', app: 'ignored',
    }], '1.2.2', '1.2.3', compare)).toBe('## [1.2.3] - 2026-03-03');
  });
});

describe('fetchUpdateNotes', () => {
  it('turns a failed request or a thrown fetch into null', async () => {
    const notFound = async () => ({ ok: false });
    expect(await fetchUpdateNotes('1.0.0', '2.0.0', compare, { url, fetch: notFound })).toBe(null);
    const throwing = async () => { throw new Error('offline'); };
    expect(await fetchUpdateNotes('1.0.0', '2.0.0', compare, { url, fetch: throwing })).toBe(null);
  });

  it('renders a successful response', async () => {
    const ok = async () => ({ ok: true, json: async () => index });
    expect(await fetchUpdateNotes('1.2.2', '1.2.3', compare, { url, fetch: ok })).toMatch(/^## \[1\.2\.3\] - 2026-03-03\n\n\*\*Comments everywhere\*\*/);
  });
});

it('does not fetch release notes without a configured feed', async () => {
  const requests = [];
  const fetch = async (requestUrl) => { requests.push(requestUrl); return { ok: true, json: async () => index }; };
  expect(await fetchReleaseNotes('1.2.3', undefined, compare, { fetch })).toBe(null);
  expect(requests).toEqual([]);
});

describe('fetchReleaseNotes', () => {
  const ok = (entries) => async () => ({ ok: true, json: async () => entries });

  it('returns the installed release alone, with its empty groups dropped', async () => {
    expect(await fetchReleaseNotes('1.2.3', undefined, compare, { url, fetch: ok(index) })).toEqual([{
      version: '1.2.3',
      date: '2026-03-03',
      title: 'Comments everywhere',
      intro: 'A short intro.',
      groups: [{ key: 'new', bullets: ['**Comments:** on code.'] }, { key: 'fixes', bullets: ['Chat: no freeze.'] }],
    }]);
  });

  it('returns what an update brings, newest first, and the target alone on the way back', async () => {
    expect((await fetchReleaseNotes('1.2.3', '1.2.1', compare, { url, fetch: ok(index) })).map((release) => release.version)).toEqual(['1.2.3', '1.2.2']);
    expect((await fetchReleaseNotes('1.2.2', '1.2.3', compare, { url, fetch: ok(index) })).map((release) => release.version)).toEqual(['1.2.2']);
  });

  it('tells a release without notes from a source it could not read', async () => {
    expect(await fetchReleaseNotes('9.9.9', undefined, compare, { url, fetch: ok(index) })).toEqual([]);
    expect(await fetchReleaseNotes('1.2.3', undefined, compare, { url, fetch: async () => ({ ok: false }) })).toBe(null);
    expect(await fetchReleaseNotes('1.2.3', undefined, compare, { url, fetch: ok({ entries: [] }) })).toBe(null);
  });
});
