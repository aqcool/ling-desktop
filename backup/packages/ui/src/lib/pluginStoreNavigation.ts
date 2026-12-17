const OPEN_PLUGIN_STORE_EVENT = "ling:open-plugin-store";

export function requestPluginStoreOpen(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(OPEN_PLUGIN_STORE_EVENT));
}

export function addPluginStoreOpenListener(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(OPEN_PLUGIN_STORE_EVENT, listener);
  return () => window.removeEventListener(OPEN_PLUGIN_STORE_EVENT, listener);
}
