import type {
  CommandsListResult,
  CommandCreateParams,
  CommandUpdateParams,
  CommandDeleteParams,
  CommandSetEnabledParams,
  UserCommand,
} from "@ling/shared";
import { ServiceChannels } from "@ling/shared";
import { createServiceDescriptor } from "../descriptors.js";

export interface ICommandsService {
  list(params: { workspacePath?: string; workspaceIdentity?: string }): Promise<CommandsListResult>;
  writeCommandFile(params: CommandCreateParams): Promise<{ command: UserCommand }>;
  updateCommandFile(params: CommandUpdateParams): Promise<{ command: UserCommand }>;
  deleteCommandFile(params: CommandDeleteParams): Promise<void>;
  setCommandEnabled(params: CommandSetEnabledParams): Promise<void>;
}

export const ICommandsService = createServiceDescriptor<ICommandsService>(ServiceChannels.Commands);
