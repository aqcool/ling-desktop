import type { LingSessionStateSnapshot } from "@ling/shared";
import type {
  LingSessionWorkspaceTarget,
  LingTaskTarget,
} from "#src/ling-session/lingSession.js";

function getWorkspaceKey(target: LingSessionWorkspaceTarget): string {
  return target.workspaceIdentity?.trim() || target.workspacePath;
}

function getSessionScopedKey(target: LingTaskTarget): string {
  return `${getWorkspaceKey(target)}\0${target.sessionId}`;
}

export function createLingDeferredDraftRegistry() {
  const sessionKeys = new Set<string>();

  return {
    remember(params: LingSessionWorkspaceTarget, snapshot: LingSessionStateSnapshot): void {
      sessionKeys.add(
        getSessionScopedKey({
          workspacePath: snapshot.session.workspace.workspacePath,
          workspaceIdentity:
            snapshot.session.workspace.workspaceIdentity ?? params.workspaceIdentity,
          sessionId: snapshot.session.sessionId,
        }),
      );
    },

    has(target: LingTaskTarget): boolean {
      return sessionKeys.has(getSessionScopedKey(target));
    },

    forget(target: LingTaskTarget): void {
      sessionKeys.delete(getSessionScopedKey(target));
    },
  };
}
