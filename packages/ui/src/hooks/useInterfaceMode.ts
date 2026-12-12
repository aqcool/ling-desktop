import { useLingStoreWithDefault } from "@/store/StoreProvider.js";

export function useIsOfficeMode(): boolean {
  return useLingStoreWithDefault((state) => state.interfaceMode === "office", false);
}
