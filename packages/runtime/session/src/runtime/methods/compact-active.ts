import type { ModelToolContract } from "@ling/contracts";
import type {
  CompactPhase,
  CompactReason,
  CompactTrigger,
  Model,
  SessionEvent,
  TraceContext,
} from "../deps.js";
import type { RuntimeMessageEntry } from "../../agent/message-history.js";
import type { SessionContext } from "../internal.js";
import type { CompactAttemptOutcome } from "./turn-loop-state.js";
import { throwIfTurnAborted } from "../helpers/index.js";
import { compactDesktopSession } from "./desktop-turn.js";
import { createRuntimeModel } from "./runtime-model.js";

export async function compactActiveConversation(
  this: SessionContext,
  customInstructions: string | undefined,
  turnTraceContext: TraceContext,
  events: SessionEvent[],
  options: {
    abortSignal?: AbortSignal;
    compactContextTelemetry?: {
      inputTokens: number;
      policyContextWindowTokens: number;
      thresholdTokens?: number;
      tokenSource: "estimate" | "provider_usage";
    };
    autoCompactThreshold?: number;
    compactReason?: CompactReason;
    initialPromptTooLongCause?: unknown;
    phase?: CompactPhase;
    sourceCommandId?: string;
    trigger?: CompactTrigger;
    model?: Model;
    agentListingTools?: readonly { name: string }[];
    activeEntries?: readonly RuntimeMessageEntry[];
    getContinuationTools?: () => readonly ModelToolContract[];
  } = {},
): Promise<{
  displayText: string;
  entries: readonly RuntimeMessageEntry[];
  outcome: Extract<CompactAttemptOutcome, "compacted" | "skipped">;
  tokenCount: number;
}> {
  throwIfTurnAborted(options.abortSignal);
  const compactModel =
    options.model ??
    createRuntimeModel(this, {
      selection: this.getSessionModelSelection(),
    });
  return compactDesktopSession(this, compactModel, turnTraceContext, events, {
    signal: options.abortSignal,
    instructions: customInstructions,
    sourceCommandId: options.sourceCommandId,
  });
}
