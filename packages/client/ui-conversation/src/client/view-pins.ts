/** In-memory pin choices for the conversation view plugins. */
import { createSnapshotStore, type ObservableSnapshot } from '@deepseek-ai/dsh-client-store'

/** Default view reached directly from the header. */
export const FIXED_VIEW_ID = 'chat'

const NO_VIEWS: readonly string[] = []

/** Unpinned View ids and their only mutation. */
export interface ViewPins {
  /** Unpinned View ids; ids of Views that are not registered stay listed. */
  readonly unpinned: ObservableSnapshot<readonly string[]>
  /**
   * Persist the plugin pin choice in memory for non-chat views.
   * @param id - View id.
   * @param pinned - Whether the view is manually pinned.
   */
  readonly setPinned: (id: string, pinned: boolean) => void
}

/**
 * Create the in-memory View pin list; the snapshot keeps its reference until the list changes.
 * @returns Unpinned View ids and the pin mutation.
 */
export function createViewPins(): ViewPins {
  const store = createSnapshotStore<{ readonly unpinned: readonly string[] }>({ unpinned: NO_VIEWS })
  return {
    unpinned: { getSnapshot: () => store.getSnapshot().unpinned, subscribe: listener => store.subscribe(listener) },
    setPinned: (id, pinned) => {
      const current = store.getSnapshot().unpinned
      if (id === FIXED_VIEW_ID || pinned !== current.includes(id)) return
      store.set({ unpinned: pinned ? current.filter(entry => entry !== id) : [...current, id] })
    },
  }
}
