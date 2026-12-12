import { subagentProfilesFromSnapshot } from "../runtime-subagents/index.js";
import { SessionCoordinator, normalizeAgentProfiles } from "@ling/session-runtime";
import type { LingAppOptions } from "./types.js";
import { loadPluginAgentTemplates, resolvePluginAgentProfiles } from "../subagents.js";
import { resolveStartupPlugins } from "./startup-marks.js";
import type { Logger } from "@ling/contracts";
export function createAgentDefinitions(
  options: LingAppOptions,
  logger: Logger,
  pluginOutcome: Awaited<ReturnType<typeof resolveStartupPlugins>>,
  pluginTemplates: ReturnType<typeof loadPluginAgentTemplates>,
): Pick<ConstructorParameters<typeof SessionCoordinator>[2], "loadAgentDefinitions"> {
  return options.readSubagentRuntimeConfig
    ? {
        loadAgentDefinitions: async (input) => {
          const snapshot = await options.readSubagentRuntimeConfig!(input);
          const parsed = subagentProfilesFromSnapshot(snapshot);
          const pluginProfiles =
            snapshot.kind === "unavailable"
              ? []
              : resolvePluginAgentProfiles(
                  {
                    logger,
                    plugins: pluginOutcome.plugins,
                    reservedProfileNames: parsed.profiles.map((profile) => profile.name),
                    modelSelectionOverrides: parsed.pluginAgentModelSelectionOverrides,
                  },
                  pluginTemplates,
                ).profiles;
          return {
            activeAgents: normalizeAgentProfiles([
              ...(options.runtimeConfig?.subagents?.profiles ?? []),
              ...parsed.profiles,
              ...pluginProfiles,
            ]),
          };
        },
      }
    : {};
}
