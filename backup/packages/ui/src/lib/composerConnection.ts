import { type ModelSelectGroupItem } from "@/lib/modelSelectionGroups.js";
import { decodeCustomModelValue } from "@/lib/lingCustomModelValue.js";
export interface ComposerConnection {
  key: string;
  label: string;
  providerId: string;
  items: ModelSelectGroupItem[];
}
export function chooseConnectionModel(items: readonly ModelSelectGroupItem[], model?: string) {
  return (
    (model
      ? items.find((item) => (decodeCustomModelValue(item.value)?.modelName ?? item.name) === model)
      : undefined) ?? items[0]
  );
}
