import type { SavedWorkflowScope, TraceContext } from "@zcode/contracts";
import type { AgentRuntimeInternal } from "../internal.js";

export type StartSavedWorkflowRunResult =
  | { ok: true; runId: string; toolCallId: string }
  | {
      ok: false;
      reason:
        | "invalid_name"
        | "not_found"
        | "invalid_args"
        | "compile_failed"
        | "session_busy"
        | "start_failed";
      message?: string;
    };

export interface AmendWorkflowRunSettingsInput {
  runId: string;
  subagentModel?: string | null;
  maxConcurrency?: number | null;
  traceContext?: TraceContext;
}

export type AmendWorkflowRunSettingsRejection =
  | "not_found"
  | "not_configurable"
  | "unchanged"
  | "script_missing"
  | "model_unavailable"
  | "compile_failed"
  | "missing_boundaries"
  | "start_failed";

export type AmendWorkflowRunSettingsResult =
  | { ok: true; runId: string; toolCallId: string; supersededRunId?: string }
  | { ok: true; retuned: true; runId: string }
  | { ok: false; reason: AmendWorkflowRunSettingsRejection; message?: string };

export async function startSavedWorkflowRun(
  this: AgentRuntimeInternal,
  _input: {
    scope: SavedWorkflowScope;
    name: string;
    args?: Record<string, unknown>;
    traceContext?: TraceContext;
  },
): Promise<StartSavedWorkflowRunResult> {
  return {
    ok: false,
    reason: "start_failed",
    message: "Dynamic workflows have been retired.",
  };
}

export async function amendWorkflowRunSettings(
  this: AgentRuntimeInternal,
  _input: AmendWorkflowRunSettingsInput,
): Promise<AmendWorkflowRunSettingsResult> {
  return {
    ok: false,
    reason: "start_failed",
    message: "Dynamic workflows have been retired.",
  };
}
