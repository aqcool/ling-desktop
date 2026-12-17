import { homedir } from "node:os";
import type { IntegratedTerminalShellOption, SystemInfo } from "@ling/shared";
import { listIntegratedTerminalShellOptions } from "./integratedTerminalShells.js";
import type { ISystemService } from "./system.js";

export interface CreateSystemServiceOptions {
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  isExecutable?: (filePath: string) => boolean;
  gitBashDiscovery?: Parameters<typeof listIntegratedTerminalShellOptions>[0]["gitBashDiscovery"];
}

export function createSystemService(options: CreateSystemServiceOptions = {}): ISystemService {
  const env = options.env ?? process.env;
  const platform = options.platform ?? process.platform;

  return {
    async info(): Promise<SystemInfo> {
      return { homedir: homedir(), platform: process.platform };
    },

    async listIntegratedTerminalShells(): Promise<IntegratedTerminalShellOption[]> {
      return listIntegratedTerminalShellOptions({
        env,
        gitBashDiscovery: options.gitBashDiscovery,
        isExecutable: options.isExecutable,
        platform,
      });
    },
  };
}
