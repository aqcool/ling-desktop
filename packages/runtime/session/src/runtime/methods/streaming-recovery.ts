const START_PLAN_BUSY_PROVIDER_CODES = new Set(["3008", "3009", "3010"]);
export const START_PLAN_BUSY_AUTO_RETRY_EXHAUSTED_MESSAGE =
  "Start Plan is busy and automatic model stream recovery reached the maximum retry count.";
export function isStartPlanBusyStreamRecoveryFailure(error: unknown): boolean {
  for (const record of walkErrorRecords(error)) {
    const context = asRecord(record.context);
    const providerCode =
      stringValue(record.providerCode) ??
      stringValue(context?.providerCode) ??
      stringValue(record.code) ??
      stringValue(context?.code);
    if (providerCode && START_PLAN_BUSY_PROVIDER_CODES.has(providerCode)) {
      return true;
    }
  }
  return false;
}

function* walkErrorRecords(error: unknown): Generator<Record<string, unknown>> {
  let current = error;
  const seen = new WeakSet<object>();
  for (let depth = 0; depth <= 6; depth += 1) {
    const record = asRecord(current);
    if (!record) return;
    if (seen.has(record)) return;
    seen.add(record);
    yield record;
    current = record.cause;
  }
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (value === null || typeof value !== "object") return undefined;
  return value as Record<string, unknown>;
}

function stringValue(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}
