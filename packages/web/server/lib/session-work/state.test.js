import { describe, expect, it } from 'vitest';
import { clearSuggestionPatch, openPatch, readWork, offerReviewPatch, suggestDonePatch, userStatePatch } from './state.js';

const withWork = (work) => ({ ling: { goal: { id: 'g' }, work } });

describe('session work state', () => {
  it('reads a work record, and a missing or malformed one as none', () => {
    expect(readWork(withWork({ state: 'open', openedAt: 1 }))).toMatchObject({ state: 'open' });
    expect(readWork({})).toBeNull();
    expect(readWork(withWork({ state: 'maybe' }))).toBeNull();
  });

  it('opens a session that is not in work and records that it opened on its own', () => {
    expect(openPatch({}, { requestAt: 5, now: 10, pinnedInWork: false })).toEqual({
      ling: { work: { state: 'open', openedAt: 10, openedBy: 'auto', doneAt: null, suggestDoneAt: null } },
    });
    expect(openPatch(withWork({ state: 'open', openedAt: 1 }), { requestAt: 5, now: 10, pinnedInWork: false })).toBeNull();
  });

  it('never opens a pinned session, and still closes one an older build left open', () => {
    const pinned = { ling: { pinned: { at: 1, list: 'l1' } } };
    expect(openPatch(pinned, { requestAt: 5, now: 10, pinnedInWork: false })).toBeNull();
    expect(userStatePatch(pinned, { state: 'open', now: 10, pinnedInWork: false })).toBeNull();
    expect(userStatePatch({ ling: { pinned: { at: 1 }, work: { state: 'open' } } }, { state: 'done', now: 10, pinnedInWork: false }))
      .toMatchObject({ ling: { work: { state: 'done', doneAt: 10 } } });
  });

  it('treats a pinned session as any other while pinned ones may be in work', () => {
    const pinned = { ling: { pinned: { at: 1 } } };
    expect(openPatch(pinned, { requestAt: 5, now: 10, pinnedInWork: true })).toMatchObject({ ling: { work: { state: 'open', openedBy: 'auto' } } });
    expect(userStatePatch(pinned, { state: 'open', now: 10, pinnedInWork: true })).toMatchObject({ ling: { work: { state: 'open', openedBy: 'user' } } });
  });

  it('reopens a closed session only for a message sent after the user closed it', () => {
    const closedAt7 = withWork({ state: 'done', doneAt: 7 });
    expect(openPatch(closedAt7, { requestAt: 5, now: 10, pinnedInWork: false })).toBeNull();
    expect(openPatch(closedAt7, { requestAt: 7, now: 10, pinnedInWork: false })).toBeNull();
    expect(openPatch(closedAt7, { requestAt: 8, now: 10, pinnedInWork: false })).toMatchObject({ ling: { work: { state: 'open' } } });
  });

  it('hints done only on a session in work, and retires the hint once', () => {
    expect(suggestDonePatch(withWork({ state: 'open' }), { now: 3 })).toEqual({ ling: { work: { suggestDoneAt: 3 } } });
    expect(suggestDonePatch(withWork({ state: 'done' }), { now: 3 })).toBeNull();
    expect(suggestDonePatch({}, { now: 3 })).toBeNull();
    expect(clearSuggestionPatch(withWork({ state: 'open', suggestDoneAt: 3 }))).toEqual({ ling: { work: { suggestDoneAt: null } } });
    expect(clearSuggestionPatch(withWork({ state: 'open' }))).toBeNull();
  });

  it('offers a review on any session, and a new turn retires both hints', () => {
    expect(offerReviewPatch({}, { now: 3 })).toEqual({ ling: { reviewOffer: { at: 3 } } });
    expect(clearSuggestionPatch({ ling: { reviewOffer: { at: 3 } } })).toEqual({ ling: { reviewOffer: null } });
    expect(clearSuggestionPatch({ ling: { work: { state: 'open', suggestDoneAt: 3 }, reviewOffer: { at: 3 } } }))
      .toEqual({ ling: { work: { suggestDoneAt: null }, reviewOffer: null } });
  });
});
