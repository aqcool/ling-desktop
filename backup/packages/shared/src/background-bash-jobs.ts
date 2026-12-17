import {
  collectVisibleLingBackgroundTaskControlItems,
  getLingBackgroundTaskControlItemElapsedMs,
  isActiveLingBackgroundTaskControlItem,
  parseLingBackgroundTaskControlItems,
  type LingBackgroundTaskControlItem,
  type LingBackgroundTaskControlStatus,
} from "./background-task-controls.js";

export type LingBackgroundBashJobStatus = LingBackgroundTaskControlStatus;
export type LingBackgroundBashJob = LingBackgroundTaskControlItem & {
  taskKind: "bash";
};

export function parseLingBackgroundBashJobs(value: unknown): LingBackgroundBashJob[] {
  return parseLingBackgroundTaskControlItems(value).filter(isBackgroundBashJob);
}

export function isActiveLingBackgroundBashJob(job: LingBackgroundBashJob): boolean {
  return isActiveLingBackgroundTaskControlItem(job);
}

export function getLingBackgroundBashJobElapsedMs(
  job: LingBackgroundBashJob,
  now = Date.now(),
): number {
  return getLingBackgroundTaskControlItemElapsedMs(job, now);
}

export function collectVisibleLingBackgroundBashJobs(
  jobs: readonly LingBackgroundBashJob[],
  now = Date.now(),
  thresholdMs = 30_000,
): Array<LingBackgroundBashJob & { elapsedMs: number }> {
  return collectVisibleLingBackgroundTaskControlItems(jobs, now, thresholdMs) as Array<
    LingBackgroundBashJob & { elapsedMs: number }
  >;
}

function isBackgroundBashJob(job: LingBackgroundTaskControlItem): job is LingBackgroundBashJob {
  return job.taskKind === "bash";
}
