import type { ModelRequestAuth } from "@ling/contracts";
import { ModelErrorCode, ModelProtocolError } from "@ling/contracts";
import { type PiModelTextRequest, type ResolvedPiModel } from "./runner-runtime.js";

export class RuntimeHeadersRefreshError extends Error {
  constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause), { cause });
    this.name = "RuntimeHeadersRefreshError";
  }
}

export async function resolveModelForAttempt(input: {
  attempt: number;
  request: PiModelTextRequest;
  resolveModel: (requestAuth?: ModelRequestAuth) => ResolvedPiModel;
}): Promise<ResolvedPiModel> {
  const signal = input.request.abortSignal;
  signal?.throwIfAborted();
  const boundModel = input.resolveModel();
  if (!input.request.refreshRuntimeHeadersBeforeAttempt) return boundModel;
  try {
    const read = async () => {
      const result = await input.request.refreshRuntimeHeadersBeforeAttempt!({
        attempt: input.attempt,
        abortSignal: signal,
        providerId: String(boundModel.providerId),
        modelId: String(boundModel.modelId),
        traceContext: input.request.traceContext,
      });
      if (!result.headersApplied || !result.requestAuth)
        throw new Error("Provider request auth was not returned before model request attempt.");
      return result.requestAuth;
    };
    const auth = await waitForHeaders(read, signal);
    signal?.throwIfAborted();
    return input.resolveModel(auth);
  } catch (error) {
    if (signal?.aborted) throw error;
    // 执行作用域凭据缺失已有稳定错误码；不能被 headers 等待的通用包装吞掉。
    if (
      error instanceof ModelProtocolError &&
      error.code === ModelErrorCode.ModelRequestAuthMissing
    )
      throw error;
    throw new RuntimeHeadersRefreshError(error);
  }
}

async function waitForHeaders<T>(run: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return run();
  signal.throwIfAborted();
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
    Promise.resolve()
      .then(() => {
        signal.throwIfAborted();
        return run();
      })
      .then(resolve, reject)
      .finally(() => signal.removeEventListener("abort", onAbort));
  });
}
