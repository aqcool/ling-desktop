import { sampleModel } from "./sample-model.js";
import { grantPermissionMode } from "../permission-full-access.js";
import {
  getSessionShellSelection,
  initializeSessionShellEnvironmentIfNeeded,
  updateConfig,
  setExecutionState,
} from "./config.js";
import { getMode, getPlanEnabled } from "./config.js";
import { getSessionModelSelection, setSessionModelSelection } from "./config.js";
import { getProjectId } from "./config.js";
import { setWorkingDirectory } from "./config.js";
import { ensureSessionPersistedForExternalActivity } from "./config.js";
import { getActiveTurnInfo } from "./config.js";
import { getTools } from "./config.js";
import { invalidateToolCache } from "./config.js";
import { getToolRegistry } from "./config.js";
import { getToolExecutor } from "./config.js";
import { subscribeEvents } from "./config.js";
import {
  markContextCompositionChanged,
  subscribeContextCompositionChanged,
} from "../context-composition/state.js";
import { getContextComposition } from "../context-composition/query.js";
import { getSessionEventStore } from "./config.js";
import { notifyExternalChildSessionEvent } from "./config.js";
import { createChildClientPorts } from "./config.js";
import { getContextBuilder } from "./config.js";
import { getPendingPermissionRequests } from "./config.js";
import { recordUserInputAutoResolutionUpdate } from "./interaction-auto-resolution.js";

import { getProjection } from "./config.js";
import { getSessionId } from "./config.js";
import { enqueueDeferredInput } from "./steering.js";
import { steerTurn } from "./steering.js";
import { beginActiveTurn } from "./steering.js";
import { reserveTurnStart } from "./steering.js";
import { releaseTurnStart } from "./steering.js";
import { finishActiveTurn } from "./steering.js";
import { createPendingInputId } from "./steering.js";
import { rejectTurnSteer } from "./steering.js";
import { hasPendingInput } from "./steering.js";
import { hasInlineGuidePendingInput } from "./steering.js";
import { fallbackPendingGuidesToQueue } from "./steering.js";
import { drainPendingInput } from "./steering.js";
import {
  enqueueBackgroundTaskNotification,
  sealBackgroundTaskNotifications,
} from "./background-notifications.js";
import { drainPendingRuntimeCommandsForActiveLoop } from "./runtime-command-active-loop.js";
import { enqueueSubagentMessage } from "./subagent-messages.js";
import {
  acquireForegroundPromotionLease,
  drainRuntimeCommandQueue,
  enqueueRuntimeCommand,
  getActiveForegroundExecutionId,
  hasActiveOrQueuedTurnWork,
  releaseForegroundPromotionLease,
  stopActiveForegroundExecution,
} from "./runtime-command-queue.js";
import { hasResidencyBlockingWork, trackResidencyBlockingWork } from "./residency.js";
import {
  clearAllPendingInputs,
  completeExternalQueueDrain,
  discardHeldPendingInputById,
  discardPendingInput,
  editPendingInputById,
  emitModeChanged,
  getPendingInputEditLock,
  lockPendingInputEdit,
  releasePendingInputEdit,
  emitModelSelected,
  markPendingInputPromoting,
  releasePendingInputReservation,
  removePendingInputById,
  reorderPendingInput,
  reservePendingInputById,
  setFollowupMode,
  setQueueAutoDrain,
} from "./steering.js";
import { discardPersistedPendingSteerInputs } from "./steering.js";
import { createDefaultSubagentPort } from "./subagent.js";
import { ensureContextInitialized, getSkillCatalog } from "./context.js";
import { createContextBuilderFromSnapshot } from "./context.js";
import { loadProjectMemoryRoot } from "./context.js";
import { logMemorySkipped } from "./context.js";
import { injectPluginReferenceReminderFromTurn } from "./plugin-reference.js";
import { initializeMcp } from "./mcp.js";
import { startMcpStartup } from "./mcp.js";
import { discoverSkillsForContext } from "./context.js";
import { createConfigOnlyContextSnapshot } from "./context.js";
import { initializeMessageHistoryFromContext } from "./context.js";
import { extractToolCallsFromResult } from "./context.js";
import { shouldStreamModelText } from "./context.js";
import { emitModelStreamingEvent } from "./model-streaming-event.js";
import { createModelStatusSink } from "./model-status.js";
import { logModelNetworkStatus } from "./model-status.js";
import { logContextUsageSnapshot } from "./context-usage.js";
import { logModelRequestSteeringContext } from "./context-usage.js";
import { buildModelMessageTailDiagnostics } from "./context-usage.js";
import { buildContextUsageSnapshot } from "./context-usage.js";
import { buildContextUsageBreakdownFromSnapshot } from "./context-usage.js";
import { buildContextUsageCategory } from "./context-usage.js";
import { buildToolUsageDetail } from "./context-usage.js";
import { buildSkillUsageDetails } from "./context-usage.js";
import { buildMessageRoleBreakdown } from "./context-usage.js";
import { estimatedMetric } from "./context-usage.js";
import { estimatedMetricFromKnown } from "./context-usage.js";
import { sumMetrics } from "./context-usage.js";
import { resumeFromStore } from "./resume.js";
import { readSessionTodosForContext } from "./resume.js";
import { readSessionTargetForContext } from "./resume.js";
import { injectTargetStateIntoMessageHistory } from "./resume.js";
import { recordTargetChanged } from "./target.js";
import { recordGoalStateChangeReminder } from "./goal-state-reminder.js";
import { continueActiveTargetIfIdle } from "./target.js";
import { continueActiveTargetLoop } from "./target-continuation-loop.js";
import { targetContinuationCandidate } from "./target.js";
import { accountTargetTurnCompletion } from "./target.js";
import { startTargetTurnAccounting } from "./target.js";
import { heartbeatTargetTurnAccounting } from "./target.js";
import { finishTargetTurnAccounting } from "./target.js";
import { pauseActiveTargetForCancellation } from "./target.js";
import { activatePausedTargetAfterResume } from "./target.js";
import { admitPrompt } from "./prompt-admission.js";
import { compactActiveConversation } from "./compact-active.js";
import { executeRewindCommand } from "./rewind.js";
import { formatRewindStatus } from "./rewind.js";
import { rewindWorkspaceToCheckpoint } from "./rewind.js";
import { finishUnavailableRewind } from "./rewind.js";
import { rewindConversationToMessage } from "./rewind-message.js";
import { rewindCascadeToMessage } from "./rewind-message.js";
import { rewindToMessage } from "./rewind-message.js";
import { rewindWorkspaceToMessage } from "./rewind-message.js";
import { restoreWorkspaceCheckpointArtifact } from "./workspace-checkpoints.js";
import { copySessionMessagesForFork } from "./workspace-checkpoints.js";
import { listWorkspaceCheckpoints } from "./workspace-checkpoints.js";
import { forkWorkspaceFromCheckpoint } from "./workspace-checkpoints.js";
import {
  createSelectionSideConversation,
  forkConversationBeforeMessage,
  forkStableConversationAtMessage,
} from "./session-fork.js";
import { loadCheckpointMessagePreviews } from "./workspace-checkpoints.js";
import { applyWorkspaceFileRewind, previewWorkspaceFileRewind } from "./file-rewind.js";
import { emitToolScheduledEvents } from "./tools.js";
import { emitFileMutationCheckpoint } from "./tools.js";
import { emitPermissionRequest } from "./tools.js";
import { resolvePermission } from "./tools.js";
import {
  cancelBackgroundTask,
  cancelRunningRuntimeBackgroundTasks,
  hasRunningBackgroundTasks,
  stopBackgroundTask,
} from "./background.js";
import { buildBackgroundTaskPayload } from "./background.js";
import { readBackgroundBashOutput } from "./background-bash-output.js";
import { createEvent } from "./events.js";
import { appendEvent } from "./events.js";
import { notifyEventSinks } from "./events.js";
import { ensureSessionPersisted, isSessionPersisted } from "./events.js";
import { buildCompactTimelinePayload } from "./compact-persistence.js";
import { persistCompactTimeline } from "./compact-persistence.js";
import { finishCompactTimelineFailure } from "./compact-persistence.js";
import { recoverInterruptedCompactTimelines } from "./compact-persistence.js";
import { persistCompactSummary } from "./compact-persistence.js";
import { recordExternalUserPrompt } from "./control-only-turn.js";
import { persistUserPrompt } from "./message-persistence.js";
import { persistSyntheticUserNotice } from "./message-persistence.js";
import { persistSyntheticUserNoticeForSession } from "./message-persistence.js";
import { persistAssistantMessage } from "./message-persistence.js";
import { persistMessage } from "./message-persistence.js";
import { persistPart } from "./message-persistence.js";
import { rebuildProjection } from "./message-persistence.js";
import {
  persistPendingWorktreeCreationTimeline,
  recordPendingModelChange,
  recordPendingWorktreeCreation,
} from "./timeline-persistence.js";
import { persistPendingModelChangeTimeline } from "./timeline-persistence.js";
import { persistAssistantTimelinePartForSession } from "./timeline-persistence.js";
import { generateWorkspaceText, testModelConnectivity } from "./workspace-generate-text.js";
import { maybeStartGoalSummaryTitleGeneration } from "./goal-summary-title.js";
import { setCustomSessionTitle } from "./session-title.js";
import {
  drainMemoryExtractions,
  isProjectMemoryEnabled,
} from "../helpers/project-memory-extraction.js";

export abstract class SessionActions {
  readonly updateConfig = updateConfig;
  readonly setExecutionState = setExecutionState;
  readonly grantPermissionMode = grantPermissionMode;
  readonly initializeSessionShellEnvironmentIfNeeded = initializeSessionShellEnvironmentIfNeeded;
  readonly getSessionShellSelection = getSessionShellSelection;
  readonly getMode = getMode;
  readonly getPlanEnabled = getPlanEnabled;
  readonly getSessionModelSelection = getSessionModelSelection;
  readonly setSessionModelSelection = setSessionModelSelection;
  readonly getProjectId = getProjectId;
  readonly setWorkingDirectory = setWorkingDirectory;
  readonly ensureSessionPersistedForExternalActivity = ensureSessionPersistedForExternalActivity;
  readonly setCustomSessionTitle = setCustomSessionTitle;
  readonly maybeStartGoalSummaryTitleGeneration = maybeStartGoalSummaryTitleGeneration;
  readonly testModelConnectivity = testModelConnectivity;
  readonly recordExternalUserPrompt = recordExternalUserPrompt;
  readonly getActiveTurnInfo = getActiveTurnInfo;
  readonly getTools = getTools;
  readonly invalidateToolCache = invalidateToolCache;
  readonly getToolRegistry = getToolRegistry;
  readonly getToolExecutor = getToolExecutor;
  readonly subscribeEvents = subscribeEvents;
  readonly getContextComposition = getContextComposition;
  readonly subscribeContextCompositionChanged = subscribeContextCompositionChanged;
  readonly markContextCompositionChanged = markContextCompositionChanged;
  readonly getSessionEventStore = getSessionEventStore;
  readonly notifyExternalChildSessionEvent = notifyExternalChildSessionEvent;
  readonly createChildClientPorts = createChildClientPorts;
  readonly getContextBuilder = getContextBuilder;
  readonly getPendingPermissionRequests = getPendingPermissionRequests;
  readonly recordUserInputAutoResolutionUpdate = recordUserInputAutoResolutionUpdate;

  readonly getProjection = getProjection;
  readonly getSessionId = getSessionId;
  readonly enqueueDeferredInput = enqueueDeferredInput;
  readonly steerTurn = steerTurn;
  readonly beginActiveTurn = beginActiveTurn;
  readonly reserveTurnStart = reserveTurnStart;
  readonly releaseTurnStart = releaseTurnStart;
  readonly finishActiveTurn = finishActiveTurn;
  readonly createPendingInputId = createPendingInputId;
  readonly rejectTurnSteer = rejectTurnSteer;
  readonly hasPendingInput = hasPendingInput;
  readonly hasInlineGuidePendingInput = hasInlineGuidePendingInput;
  readonly fallbackPendingGuidesToQueue = fallbackPendingGuidesToQueue;
  readonly drainPendingInput = drainPendingInput;
  readonly enqueueRuntimeCommand = enqueueRuntimeCommand;
  readonly drainRuntimeCommandQueue = drainRuntimeCommandQueue;
  readonly hasActiveOrQueuedTurnWork = hasActiveOrQueuedTurnWork;
  readonly hasResidencyBlockingWork = hasResidencyBlockingWork;
  readonly trackResidencyBlockingWork = trackResidencyBlockingWork;
  readonly acquireForegroundPromotionLease = acquireForegroundPromotionLease;
  readonly getActiveForegroundExecutionId = getActiveForegroundExecutionId;
  readonly releaseForegroundPromotionLease = releaseForegroundPromotionLease;
  readonly stopActiveForegroundExecution = stopActiveForegroundExecution;
  readonly enqueueBackgroundTaskNotification = enqueueBackgroundTaskNotification;
  readonly enqueueSubagentMessage = enqueueSubagentMessage;
  readonly drainPendingRuntimeCommandsForActiveLoop = drainPendingRuntimeCommandsForActiveLoop;
  readonly sealBackgroundTaskNotifications = sealBackgroundTaskNotifications;
  readonly discardPendingInput = discardPendingInput;
  readonly removePendingInputById = removePendingInputById;
  readonly reservePendingInputById = reservePendingInputById;
  readonly markPendingInputPromoting = markPendingInputPromoting;
  readonly releasePendingInputReservation = releasePendingInputReservation;
  readonly editPendingInputById = editPendingInputById;
  readonly lockPendingInputEdit = lockPendingInputEdit;
  readonly releasePendingInputEdit = releasePendingInputEdit;
  readonly getPendingInputEditLock = getPendingInputEditLock;
  readonly reorderPendingInput = reorderPendingInput;
  readonly setQueueAutoDrain = setQueueAutoDrain;
  readonly completeExternalQueueDrain = completeExternalQueueDrain;
  readonly setFollowupMode = setFollowupMode;
  readonly emitModelSelected = emitModelSelected;
  readonly emitModeChanged = emitModeChanged;
  readonly discardPersistedPendingSteerInputs = discardPersistedPendingSteerInputs;
  readonly discardHeldPendingInputById = discardHeldPendingInputById;
  readonly clearAllPendingInputs = clearAllPendingInputs;
  readonly createDefaultSubagentPort = createDefaultSubagentPort;
  readonly ensureContextInitialized = ensureContextInitialized;
  readonly getSkillCatalog = getSkillCatalog;
  readonly createContextBuilderFromSnapshot = createContextBuilderFromSnapshot;
  readonly loadProjectMemoryRoot = loadProjectMemoryRoot;
  readonly logMemorySkipped = logMemorySkipped;
  readonly injectPluginReferenceReminderFromTurn = injectPluginReferenceReminderFromTurn;
  readonly initializeMcp = initializeMcp;
  readonly startMcpStartup = startMcpStartup;
  readonly discoverSkillsForContext = discoverSkillsForContext;
  readonly createConfigOnlyContextSnapshot = createConfigOnlyContextSnapshot;
  readonly initializeMessageHistoryFromContext = initializeMessageHistoryFromContext;
  readonly extractToolCallsFromResult = extractToolCallsFromResult;
  readonly shouldStreamModelText = shouldStreamModelText;
  readonly emitModelStreamingEvent = emitModelStreamingEvent;
  readonly createModelStatusSink = createModelStatusSink;
  readonly logModelNetworkStatus = logModelNetworkStatus;
  readonly logContextUsageSnapshot = logContextUsageSnapshot;
  readonly logModelRequestSteeringContext = logModelRequestSteeringContext;
  readonly buildModelMessageTailDiagnostics = buildModelMessageTailDiagnostics;
  readonly buildContextUsageSnapshot = buildContextUsageSnapshot;
  readonly buildContextUsageBreakdownFromSnapshot = buildContextUsageBreakdownFromSnapshot;
  readonly buildContextUsageCategory = buildContextUsageCategory;
  readonly buildToolUsageDetail = buildToolUsageDetail;
  readonly buildSkillUsageDetails = buildSkillUsageDetails;
  readonly buildMessageRoleBreakdown = buildMessageRoleBreakdown;
  readonly estimatedMetric = estimatedMetric;
  readonly estimatedMetricFromKnown = estimatedMetricFromKnown;
  readonly sumMetrics = sumMetrics;
  readonly resumeFromStore = resumeFromStore;
  readonly readSessionTodosForContext = readSessionTodosForContext;
  readonly readSessionTargetForContext = readSessionTargetForContext;
  readonly injectTargetStateIntoMessageHistory = injectTargetStateIntoMessageHistory;
  readonly recordTargetChanged = recordTargetChanged;
  readonly recordGoalStateChangeReminder = recordGoalStateChangeReminder;
  readonly continueActiveTargetIfIdle = continueActiveTargetIfIdle;
  readonly continueActiveTargetLoop = continueActiveTargetLoop;
  readonly targetContinuationCandidate = targetContinuationCandidate;
  readonly accountTargetTurnCompletion = accountTargetTurnCompletion;
  readonly startTargetTurnAccounting = startTargetTurnAccounting;
  readonly heartbeatTargetTurnAccounting = heartbeatTargetTurnAccounting;
  readonly finishTargetTurnAccounting = finishTargetTurnAccounting;
  readonly pauseActiveTargetForCancellation = pauseActiveTargetForCancellation;
  readonly activatePausedTargetAfterResume = activatePausedTargetAfterResume;
  readonly admitPrompt = admitPrompt;
  readonly compactActiveConversation = compactActiveConversation;
  readonly executeRewindCommand = executeRewindCommand;
  readonly formatRewindStatus = formatRewindStatus;
  readonly rewindWorkspaceToCheckpoint = rewindWorkspaceToCheckpoint;
  readonly rewindToMessage = rewindToMessage;
  readonly rewindCascadeToMessage = rewindCascadeToMessage;
  readonly rewindConversationToMessage = rewindConversationToMessage;
  readonly rewindWorkspaceToMessage = rewindWorkspaceToMessage;
  readonly finishUnavailableRewind = finishUnavailableRewind;
  readonly restoreWorkspaceCheckpointArtifact = restoreWorkspaceCheckpointArtifact;
  readonly copySessionMessagesForFork = copySessionMessagesForFork;
  readonly listWorkspaceCheckpoints = listWorkspaceCheckpoints;
  readonly forkWorkspaceFromCheckpoint = forkWorkspaceFromCheckpoint;
  readonly forkStableConversationAtMessage = forkStableConversationAtMessage;
  readonly createSelectionSideConversation = createSelectionSideConversation;
  readonly forkConversationBeforeMessage = forkConversationBeforeMessage;
  readonly loadCheckpointMessagePreviews = loadCheckpointMessagePreviews;
  readonly previewWorkspaceFileRewind = previewWorkspaceFileRewind;
  readonly applyWorkspaceFileRewind = applyWorkspaceFileRewind;
  readonly emitToolScheduledEvents = emitToolScheduledEvents;
  readonly emitFileMutationCheckpoint = emitFileMutationCheckpoint;
  readonly emitPermissionRequest = emitPermissionRequest;
  readonly resolvePermission = resolvePermission;
  readonly readBackgroundBashOutput = readBackgroundBashOutput;
  readonly cancelBackgroundTask = cancelBackgroundTask;
  readonly stopBackgroundTask = stopBackgroundTask;
  readonly cancelRunningRuntimeBackgroundTasks = cancelRunningRuntimeBackgroundTasks;
  readonly hasRunningBackgroundTasks = hasRunningBackgroundTasks;
  readonly buildBackgroundTaskPayload = buildBackgroundTaskPayload;
  readonly createEvent = createEvent;
  readonly appendEvent = appendEvent;
  readonly notifyEventSinks = notifyEventSinks;
  readonly ensureSessionPersisted = ensureSessionPersisted;
  readonly isSessionPersisted = isSessionPersisted;
  readonly buildCompactTimelinePayload = buildCompactTimelinePayload;
  readonly persistCompactTimeline = persistCompactTimeline;
  readonly finishCompactTimelineFailure = finishCompactTimelineFailure;
  readonly recoverInterruptedCompactTimelines = recoverInterruptedCompactTimelines;
  readonly persistCompactSummary = persistCompactSummary;
  readonly persistUserPrompt = persistUserPrompt;
  readonly recordPendingModelChange = recordPendingModelChange;
  readonly recordPendingWorktreeCreation = recordPendingWorktreeCreation;
  readonly persistPendingWorktreeCreationTimeline = persistPendingWorktreeCreationTimeline;
  readonly persistPendingModelChangeTimeline = persistPendingModelChangeTimeline;
  readonly persistSyntheticUserNotice = persistSyntheticUserNotice;
  readonly persistSyntheticUserNoticeForSession = persistSyntheticUserNoticeForSession;
  readonly persistAssistantTimelinePartForSession = persistAssistantTimelinePartForSession;
  readonly persistAssistantMessage = persistAssistantMessage;
  readonly persistMessage = persistMessage;
  readonly persistPart = persistPart;
  readonly rebuildProjection = rebuildProjection;
  readonly generateWorkspaceText = generateWorkspaceText;
  readonly sampleModel = sampleModel;
  readonly drainMemoryExtractions = drainMemoryExtractions;
  readonly isProjectMemoryEnabled = isProjectMemoryEnabled;
}
