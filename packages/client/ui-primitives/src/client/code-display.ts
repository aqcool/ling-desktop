import { useSyncExternalStore } from 'react'

// Code surfaces live in independent plugin bundles. The theme projects their
// shared defaults on the document, and individual toolbar choices take priority.
function subscribe(notify: () => void) {
  document.addEventListener('ling-code-display', notify)
  return () => { document.removeEventListener('ling-code-display', notify) }
}

const read = () => document.body.dataset.codeDisplay

/** Read the device's line-number and wrapping defaults when a theme is installed. */
export function useCodeDisplay() {
  const display = useSyncExternalStore(subscribe, read, () => undefined)
  return { lineNumbers: display?.startsWith('numbered'), wrap: display?.endsWith('-wrap') }
}
