/** One mirror of the Host-backed controls in the Appearance section. */
import { defineStore, type EngineStoreHandle } from '@deepseek-ai/dsh-client-store'
import { DEFAULT_FONT_SIZES, type FontFamilies, type FontSizes, type ThemePreference } from '../theme-settings.ts'

/** Font settings read by the size and family rows. */
export interface FontRowState {
  fontSizes: FontSizes
  fontFamilies: FontFamilies
  revision: number
}

/** Persisted preference, independent of the resolved system color scheme. */
export interface AppearanceRowState extends FontRowState {
  preference: ThemePreference
}

type AppearanceRowActions = {
  sync: (draft: AppearanceRowState, snapshot: AppearanceRowState) => void
}

/** Mirror a theme revision atomically for every row. */
export function createAppearanceRowStore(): EngineStoreHandle<AppearanceRowState, AppearanceRowActions> {
  return defineStore({
    init: (): AppearanceRowState => ({
      preference: 'system', fontSizes: DEFAULT_FONT_SIZES, fontFamilies: { text: '', code: '', terminal: '' }, revision: -1,
    }),
    actions: {
      sync: (d, { preference, fontSizes, fontFamilies, revision }: AppearanceRowState) => {
        if (revision <= d.revision) return
        d.preference = preference
        d.fontSizes = fontSizes
        d.fontFamilies = fontFamilies
        d.revision = revision
      },
    },
  })
}
