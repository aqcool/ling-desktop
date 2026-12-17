import type { EffectiveModelSelectionResult } from "@ling/shared/model-selection";
import {
  validateModelSelectionOptions,
  type ModelSelection,
  type ProviderRegistryView,
} from "./registry.js";
export type { EffectiveModelSelectionResult } from "@ling/shared/model-selection";

/**
 * 只解析未来执行的意图，不改原选择、持久记录或已固定请求。
 */
export function resolveEffectiveModelSelection(input: {
  readonly selection: ModelSelection | null;
  readonly registry: ProviderRegistryView;
}): EffectiveModelSelectionResult {
  const original = input.selection;
  if (!original)
    return Object.freeze({ effectiveSelection: null, selectionIssue: "selection-missing" });
  const { providerId } = original;
  const provider = input.registry.providers.find(
    (candidate) => candidate.providerId === providerId,
  );
  if (!provider || provider.config.visibility === "hidden") {
    return Object.freeze({ effectiveSelection: null, selectionIssue: "provider-not-found" });
  }
  const model = provider.models.find((candidate) => candidate.modelId === original.modelId);
  if (!model) return Object.freeze({ effectiveSelection: null, selectionIssue: "model-not-found" });
  const validation = validateModelSelectionOptions(model, original);
  const selection = Object.freeze({
    providerId,
    modelId: original.modelId,
    ...((validation.ok || validation.code === "service-tier-not-supported") && original.options
      ? { options: Object.freeze({ ...original.options }) }
      : {}),
  });
  return Object.freeze({
    effectiveSelection: selection,
    ...(!validation.ok &&
    (validation.code === "reasoning-level-missing" ||
      validation.code === "reasoning-level-not-supported" ||
      validation.code === "service-tier-not-supported")
      ? { selectionIssue: validation.code }
      : {}),
  });
}
