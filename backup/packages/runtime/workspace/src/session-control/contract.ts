import type { AppSessionControl, AppSessionTrustedContext } from "@ling/session-control/contracts";
import type { LingProtocolAgentServerContext } from "../ling-protocol/server-types.js";

export interface AppSessionControlBindingOptions {
  requestClient: LingProtocolAgentServerContext["requestClient"];
  sessionId: string;
  workspacePath: string;
  workspaceIdentity?: string;
  sourceServerId?: string;
  workspaceToolsEnabled?: boolean;
}
export interface AppSessionControlBinding {
  kind: "app";
  workspaceTools?: import("@ling/shared").PiWorkspaceTools;
  control: AppSessionControl;
  /** 模型工具是会话类调用方：上下文总带根会话。 */
  context(): AppSessionTrustedContext;
}
