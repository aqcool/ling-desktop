import type { GitProcess, GitSpawnOptions } from './index.js';

declare global {
  var lingGitSpawn: ((file: string, args: readonly string[], options?: GitSpawnOptions) => GitProcess) | undefined;
  var lingSimpleGitRouted: boolean | undefined;
}
