import {
  decodeCustomModelValue,
  getLingAgentAvailableModes,
  normalizeAvailableLingMode,
  parseModelPickerValue as parseSharedModelSelection,
  type LingConfigOption,
  type LingSessionMode,
  type ModelSelection,
} from "@ling/shared";

const MODE_CONFIG_ID = "mode";

export const BACKGROUND_AGENT_LAUNCH_RECEIPT_PREFIX = "Async agent launched successfully.";

export function parseModelPickerValue(value: string): ModelSelection {
  const customModel = decodeCustomModelValue(value);
  if (customModel?.providerId && customModel.modelName) {
    return {
      providerId: customModel.providerId,
      modelId: customModel.modelName,
    };
  }
  return parseSharedModelSelection(value);
}

export function lingWorkspacePresentationToConfigOptions(
  mode: LingSessionMode,
): LingConfigOption[] {
  return [
    {
      id: MODE_CONFIG_ID,
      name: "Mode",
      category: "mode",
      type: "select",
      currentValue: normalizeAvailableLingMode(mode),
      options: getLingAgentAvailableModes().map((item) => ({
        value: item.id,
        name: item.name,
        description: item.description,
      })),
    },
  ];
}
