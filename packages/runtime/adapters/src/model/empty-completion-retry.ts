import { ModelErrorCode, ModelFailureReason, ModelRetryReason } from "@zcode/contracts";
import type { ClassifiedModelFailure } from "./failure-classifier.js";

export const EMPTY_COMPLETION_MAX_RETRIES = 1;
export const EMPTY_COMPLETION_MESSAGE =
  "Model returned no text, no tool calls, and no usage before completing the turn.";

export function createEmptyCompletionFailure(): ClassifiedModelFailure {
  return {
    code: ModelErrorCode.InvalidModelResponse,
    message: EMPTY_COMPLETION_MESSAGE,
    reason: ModelFailureReason.Unknown,
    retryReason: ModelRetryReason.ServerError,
    retryable: true,
  };
}

export class EmptyCompletionError extends Error {
  constructor() {
    super(EMPTY_COMPLETION_MESSAGE);
  }
}
