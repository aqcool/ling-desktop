import { describe, expect, it } from 'vitest'
import { createAppearanceRowStore } from '../src/client/settings-store.ts'

describe('createAppearanceRowStore', () => {
  it('starts with the default appearance and font settings', () => {
    const store = createAppearanceRowStore().create()
    expect(store.getSnapshot()).toEqual({
      preference: 'system', revision: -1,
      fontSizes: { text: 14, code: 11, terminal: 13 },
      fontFamilies: { text: '', code: '', terminal: '' },
    })
  })

  it('mirrors color and fonts together and ignores stale or duplicate revisions', () => {
    const store = createAppearanceRowStore().create()
    const initial = store.getSnapshot()
    const next = {
      preference: 'dark' as const, revision: 3,
      fontSizes: { text: 16, code: 12, terminal: 14 },
      fontFamilies: { text: '"Inter"', code: '', terminal: '' },
    }
    store.actions.sync({ ...initial, revision: 0 })
    expect(store.getSnapshot().revision).toBe(0)
    store.actions.sync(next)
    expect(store.getSnapshot()).toEqual(next)
    store.actions.sync({ ...initial, revision: 2 })
    store.actions.sync({ ...initial, revision: 3 })
    expect(store.getSnapshot()).toEqual(next)
  })
})
