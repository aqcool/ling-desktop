import {
  LING_AGENT_PROVIDER,
  LING_COMMAND_AGENT_SOURCES,
  type LingProvider,
  type CommandAgentSource,
} from "@ling/shared";

export const COMMAND_AGENT_SOURCES = [
  ...LING_COMMAND_AGENT_SOURCES,
] as const satisfies readonly CommandAgentSource[];

export const COMMAND_AGENT_SOURCE_META: Record<
  CommandAgentSource,
  {
    labelId: string;
    provider: LingProvider;
    pathHint: string;
  }
> = {
  lingAgent: {
    labelId: "settings.commands.source.lingAgent",
    pathHint: "~/.ling/commands",
    provider: LING_AGENT_PROVIDER,
  },
};
