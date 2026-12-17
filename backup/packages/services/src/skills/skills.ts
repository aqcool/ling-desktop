import type { SkillsListResult } from "@ling/shared";
import { ServiceChannels } from "@ling/shared";
import { createServiceDescriptor } from "../descriptors.js";

export interface ISkillsService {
  list(params: { workspacePath: string; workspaceIdentity?: string }): Promise<SkillsListResult>;
  setEnabled(params: {
    workspacePath: string;
    workspaceIdentity?: string;
    skillId: string;
    enabled: boolean;
  }): Promise<void>;
  deleteSkill(params: {
    workspacePath: string;
    workspaceIdentity?: string;
    skillId: string;
  }): Promise<void>;
}

export const ISkillsService = createServiceDescriptor<ISkillsService>(ServiceChannels.Skills);
