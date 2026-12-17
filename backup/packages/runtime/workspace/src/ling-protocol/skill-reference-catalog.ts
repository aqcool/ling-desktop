// Composer Skill 只读 catalog。
// 与 Skills Settings 管理接口分离：这里的 sessionId 决定 authority，不提供启停/删除能力。
import {
  lingSkillsReferenceCatalogParamsSchema,
  type LingSkillsReferenceCatalogResult,
} from "@ling/shared";
import {
  parseParams,
  requireSession,
  type LingProtocolAgentServerContext,
} from "./server-types.js";

export async function getSkillReferenceCatalog(
  context: LingProtocolAgentServerContext,
  rawParams: unknown,
): Promise<LingSkillsReferenceCatalogResult> {
  const params = parseParams(lingSkillsReferenceCatalogParamsSchema, rawParams);
  if (params.sessionId) {
    const record = requireSession(context, params.sessionId);
    return { authority: "session", ...(await record.app.getSkillCatalog()) };
  }
  const { listPiSkills } = await import("@ling/pi-runtime");
  return {
    authority: "workspace",
    extensions: [],
    skills: await listPiSkills(
      params.workspace.workspacePath,
      context.deps.env?.PI_CODING_AGENT_DIR,
    ),
  };
}
