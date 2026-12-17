import { ModelRetryReason } from "@ling/contracts";
import { ReasoningRepairRequest } from "./reasoning-history-normalization.js";
import {
  EmptyCompletionError,
  EMPTY_COMPLETION_MAX_RETRIES,
  createEmptyCompletionFailure,
} from "./empty-completion-retry.js";
import { recordStreamTextDebug } from "./runner-debug.js";
import {
  ModelTransportKind,
  type Logger,
  type ModelRequestAuth,
  type NativeModelRequest,
  type ModelStatusSink,
} from "@ling/contracts";
import { classifyModelFailure } from "./failure-classifier.js";
import { admitAttempt, type AttemptAdmission } from "./request-admission.js";
import {
  isUnboundedRetryBudget,
  retryBudgetAllows,
  retryBudgetMaxAttempts,
} from "./retry-budget.js";
import type { ResolvedPiModelRetryOptions } from "./retry-policy.js";
import {
  calculateRetryDelay,
  retryDelayWithAdmissionCooldown,
  toAdapterError,
} from "./runner-retry.js";
import type { PiModelTextRequest, ResolvedPiModel } from "./runner-runtime.js";
import { resolveModelForAttempt, RuntimeHeadersRefreshError } from "./runner-runtime-headers.js";
import {
  admissionWaitPublishers,
  createAttemptStatusContext,
  createStatusContext,
  publishModelStatus,
  withResolvedRequestTarget,
} from "./runner-status.js";
import {
  createLinkedAbortController,
  readNextWithStreamIdleTimeout,
  resolveModelStreamIdleTimeoutMs,
} from "./stream-idle-timeout.js";

export function prepareNativeRequest(input: {
  request: PiModelTextRequest;
  maxTokens: number;
  resolved: ResolvedPiModel;
  resolveModel: (auth?: ModelRequestAuth) => ResolvedPiModel;
  retry: ResolvedPiModelRetryOptions;
  debug?: { debugDir?: string; isDev: boolean; modelIoFullRetentionEnabled: boolean };
  streamIdleTimeoutMs: number;
  logger?: Logger;
  statusSink?: ModelStatusSink;
}): NativeModelRequest {
  const { request, resolved, retry, logger, statusSink } = input;
  const base = createStatusContext({
    request,
    resolved,
    transport: ModelTransportKind.Sse,
    maxAttempts: retryBudgetMaxAttempts(request.modelRetryBudget, retry.maxAttempts),
  });
  const managed = Boolean(
    request.modelRequestAdmission ||
    request.refreshRuntimeHeadersBeforeAttempt ||
    isUnboundedRetryBudget(request.modelRetryBudget),
  );
  const providerRetries = managed ? 0 : Math.max(0, retry.maxAttempts - 1);
  let count = 0;
  let emptyResponses = 0;
  let repairs = 0;
  return {
    providerRetries,
    maxRetryDelayMs: retry.maxDelayMs,
    maxTokens: input.maxTokens,
    attempt(signal) {
      const attempt = ++count;
      const started = Date.now();
      const linked = createLinkedAbortController(signal);
      const timeoutMs = resolveModelStreamIdleTimeoutMs({
        baseTimeoutMs: input.streamIdleTimeoutMs,
        retryNumber: (request.streamIdleTimeoutRetryNumber ?? 0) + attempt - 1,
      });
      let context = createAttemptStatusContext(base, attempt);
      let admission: AttemptAdmission | undefined;
      let target = resolved;
      const record = (
        error?: unknown,
        response?: Partial<import("@ling/contracts").ModelTextResult>,
      ) => {
        if (input.debug)
          recordStreamTextDebug({
            ...input.debug,
            attempt,
            startedAt: started,
            requestId: context.requestId,
            request,
            resolved: target,
            error,
            response,
          });
      };
      const sinks = () => ({
        logger,
        statusSink,
        requestStatusSink: request.statusSink,
        admissionTicket: admission?.ticket,
      });
      const status = () => ({ ...context, attempt, timestamp: new Date().toISOString() });
      return {
        signal: linked.signal,
        async open() {
          linked.signal.throwIfAborted();
          admission = await admitAttempt({
            admission: request.modelRequestAdmission,
            model: { providerId: resolved.providerId, modelId: resolved.modelId },
            signal: linked.signal,
            ...admissionWaitPublishers(context, attempt, sinks()),
          });
          target = await resolveModelForAttempt({
            attempt,
            resolveModel: input.resolveModel,
            request: { ...request, abortSignal: linked.signal },
          });
          context = withResolvedRequestTarget(context, target);
          const connection = target.nativeConnection?.();
          if (!connection) throw new Error("Desktop model transport unavailable");
          await publishModelStatus({ ...status(), type: "model_request_started" }, sinks());
          return connection;
        },
        next: (iterator) =>
          readNextWithStreamIdleTimeout(iterator, {
            abortController: linked.controller,
            onTimeout: (error) =>
              publishModelStatus(
                {
                  ...status(),
                  type: "model_stream_stalled",
                  idleMs: error.idleMs,
                  timeoutMs: error.timeoutMs,
                  message: error.message,
                },
                sinks(),
              ),
            timeoutMs,
          }),
        async complete({ usage, finishReason }) {
          record(undefined, { usage, finishReason });
          await publishModelStatus(
            {
              ...status(),
              type: "model_request_completed",
              durationMs: Date.now() - started,
              usage,
              finishReason,
            },
            sinks(),
          );
        },
        async failed(error, committed) {
          record(error);
          const empty = error instanceof EmptyCompletionError;
          const failure = empty
            ? createEmptyCompletionFailure()
            : classifyModelFailure(error, signal);
          const repair = error instanceof ReasoningRepairRequest && repairs === 0;
          const transient = !(error instanceof RuntimeHeadersRefreshError) && failure.retryable;
          if (
            !signal.aborted &&
            !committed &&
            (!empty || ++emptyResponses <= EMPTY_COMPLETION_MAX_RETRIES) &&
            (repair ||
              ((managed || empty) &&
                transient &&
                retryBudgetAllows(request.modelRetryBudget, attempt - repairs, retry.maxAttempts)))
          ) {
            if (repair) repairs++;
            const delayMs = repair
              ? 0
              : retryDelayWithAdmissionCooldown({
                  admission: request.modelRequestAdmission,
                  backoffMs: calculateRetryDelay(retry, attempt, failure.retryAfterMs),
                  jitter: retry.jitter,
                  statusContext: context,
                }).delayMs;
            await publishModelStatus(
              {
                ...status(),
                type: "model_retry_scheduled",
                nextAttempt: attempt + 1,
                delayMs,
                reason: repair ? ModelRetryReason.ReasoningSignatureRepair : failure.retryReason,
                message: failure.message,
                statusCode: failure.statusCode,
                retryAfterMs: failure.retryAfterMs,
                errorCode: failure.code,
              },
              sinks(),
            );
            return delayMs;
          }
          await publishModelStatus(
            {
              ...status(),
              type: "model_request_failed",
              durationMs: Date.now() - started,
              reason: failure.reason,
              message: failure.message,
              statusCode: failure.statusCode,
              errorCode: failure.code,
              retryable: false,
              streamOutputCommitted: committed,
            },
            { ...sinks(), failureError: error },
          );
          signal.throwIfAborted();
          throw toAdapterError(error, failure, context, attempt);
        },
        dispose() {
          linked.cleanup();
          linked.controller.abort();
          admission?.release();
        },
      };
    },
  };
}
