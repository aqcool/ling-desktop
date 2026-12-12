export { SessionCoordinator } from "./runtime/session-coordinator.js";
export type {
  WorkspaceGenerateTextInput,
  WorkspaceGenerateTextResult,
} from "./runtime/methods/workspace-generate-text.js";

export type {
  ActiveTurnInfo,
  SessionConfig,
  SessionDependencies,
  ConversationRewindResult,
  EditPendingInputOptions,
  EditPendingInputResult,
  ExecuteTurnOptions,
  LockPendingInputEditResult,
  McpStartupPolicy,
  ModelExecutionContext,
  PromptAdmissionOptions,
  PromptAdmissionReceipt,
  PermissionDecisionResult,
  ProviderRuntimeHeadersPort,
  ResumeSessionOptions,
  ResumeSessionResult,
  StopActiveForegroundExecutionOptions,
  StopActiveForegroundExecutionResult,
  StableConversationForkTargetCwd,
  TurnResult,
  WorkspaceCheckpointSummary,
  WorkspaceFileRewindApplyResult,
  WorkspaceFileRewindPreview,
  WorkspaceForkResult,
  WorkspaceRewindRestoredFile,
  WorkspaceRewindResult,
} from "./runtime/types.js";

import type { SessionCoordinator } from "./runtime/session-coordinator.js";
import type { SessionConfig } from "./runtime/types.js";

export interface RuntimeFactory {
  create(config: SessionConfig): Promise<SessionCoordinator>;
}
