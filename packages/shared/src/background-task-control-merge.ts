import type { LingBackgroundTaskControlItem } from "./background-task-controls.js";

export function mergeLingBackgroundTaskControlItems(
  current: readonly LingBackgroundTaskControlItem[],
  updates: readonly LingBackgroundTaskControlItem[],
): LingBackgroundTaskControlItem[] {
  const jobsById = new Map(current.map((job) => [job.jobId, job] as const));
  for (const job of updates) {
    jobsById.set(job.jobId, job);
  }
  return Array.from(jobsById.values());
}
