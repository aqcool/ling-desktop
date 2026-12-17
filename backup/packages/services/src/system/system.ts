import type { IntegratedTerminalShellOption, SystemInfo } from "@ling/shared";
import { ServiceChannels } from "@ling/shared";
import { createServiceDescriptor } from "../descriptors.js";

export interface ISystemService {
  info(): Promise<SystemInfo>;
  listIntegratedTerminalShells(): Promise<IntegratedTerminalShellOption[]>;
}

export const ISystemService = createServiceDescriptor<ISystemService>(ServiceChannels.System);
