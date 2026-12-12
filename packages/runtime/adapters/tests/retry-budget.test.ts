import { describe, expect, it } from "vitest";
import { ModelRetryBudget } from "@ling/contracts";
import {
  isSingleAttemptRetryBudget,
  isUnboundedRetryBudget,
  resolveRetryOptionsForBudget,
  retryBudgetAllows,
  retryBudgetMaxAttempts,
  SINGLE_ATTEMPT_MAX_ATTEMPTS,
  UNBOUNDED_RETRY_MAX_ATTEMPTS,
} from "../src/model/retry-budget.js";
const RETRY = { baseDelayMs: 0, jitter: false, maxAttempts: 3, maxDelayMs: 0 };
describe("retry budget predicates", () => {
  it("default budget keeps the configured attempt gates", () => {
    expect(isUnboundedRetryBudget(undefined)).toBe(false);
    expect(isUnboundedRetryBudget(ModelRetryBudget.Default)).toBe(false);
    expect(retryBudgetAllows(undefined, 2, 3)).toBe(true);
    expect(retryBudgetAllows(undefined, 3, 3)).toBe(false);
    expect(retryBudgetMaxAttempts(undefined, 11)).toBe(11);
  });

  it("unbounded budget never exhausts and reports the 0 marker", () => {
    expect(isUnboundedRetryBudget(ModelRetryBudget.Unbounded)).toBe(true);
    expect(retryBudgetAllows(ModelRetryBudget.Unbounded, 1_000, 3)).toBe(true);
    expect(retryBudgetMaxAttempts(ModelRetryBudget.Unbounded, 11)).toBe(
      UNBOUNDED_RETRY_MAX_ATTEMPTS,
    );
    expect(UNBOUNDED_RETRY_MAX_ATTEMPTS).toBe(0);
  });

  // docs/highspeed/highspeed-card-spec.md §2.2「加速请求 0 次重试」：single-attempt 只把本次请求的
  // maxAttempts 收敛为 1，其余闸门与状态事件如实读这个值。
  it("single-attempt budget collapses maxAttempts to 1 and reports it as-is", () => {
    const resolved = RETRY;
    expect(isSingleAttemptRetryBudget(ModelRetryBudget.SingleAttempt)).toBe(true);
    expect(isSingleAttemptRetryBudget(ModelRetryBudget.Default)).toBe(false);
    expect(isSingleAttemptRetryBudget(undefined)).toBe(false);
    expect(resolveRetryOptionsForBudget(resolved, ModelRetryBudget.SingleAttempt)).toEqual({
      ...resolved,
      maxAttempts: SINGLE_ATTEMPT_MAX_ATTEMPTS,
    });
    expect(resolveRetryOptionsForBudget(resolved, ModelRetryBudget.Default)).toBe(resolved);
    expect(resolveRetryOptionsForBudget(resolved, undefined)).toBe(resolved);
    expect(retryBudgetAllows(ModelRetryBudget.SingleAttempt, 1, SINGLE_ATTEMPT_MAX_ATTEMPTS)).toBe(
      false,
    );

    expect(
      retryBudgetMaxAttempts(ModelRetryBudget.SingleAttempt, SINGLE_ATTEMPT_MAX_ATTEMPTS),
    ).toBe(1);
  });
});
