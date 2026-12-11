import type { ContextMeterProps, ModelEffortProps } from "./contract.js";

export const contextUsage = {
  used: 64000,
  limit: 200000,
  autoCompactThresholdTokens: 160000,
  segments: [],
} satisfies ContextMeterProps;
export const effort = {
  label: "高",
  progress: 100,
  count: 3,
  highspeed: false,
} satisfies ModelEffortProps;
