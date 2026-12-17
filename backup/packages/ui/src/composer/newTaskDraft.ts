import { isRemoteWorkspaceIdentity } from "@ling/shared";
import { readPiDefaultPermission } from "@/lib/piPermissions.js";
import type { ComposerInitialConfig } from "@/store/lingSessionStoreTypes.js";
import type { ModelSelection } from "@ling/shared/model-selection";
import type { ModelSelectionView } from "@ling/services";
import { readComposerRecent, resolveDraftInitialModelSelection } from "@/lib/composerRecent.js";
import {
  readComposerDraft,
  DRAFT_SCOPE_ROOT,
  type ComposerDraft,
  type ComposerScope,
  resolveComposerScope,
  readComposerWorkspaceScope,
} from "@/sessions/composerDraftStore.js";

/**
 * 普通新任务与首次分享导入共用初始化；保留 Recent 原意图，由公共 View 解析有效选择。
 * recentModelSelection 只在模型取自 Recent 时返回，供草稿模型迁移识别来源。
 */
export function initializeNewTaskDraft(
  draft: ComposerDraft,
  workspacePath: string,
  workspaceIdentity: string | undefined,
  view: ModelSelectionView,
  scope?: ComposerScope,
): { draft: ComposerDraft; recentModelSelection?: ModelSelection } {
  const recent = readComposerRecent(workspacePath, workspaceIdentity, undefined, scope);
  return {
    draft: {
      ...draft,
      // 本机新任务仅读取显式保存的审批策略，不从最近使用记录继承高权限。
      mode:
        scope?.clientNamespace === "desktop" && !isRemoteWorkspaceIdentity(workspaceIdentity ?? "")
          ? readPiDefaultPermission()
          : recent?.mode === "plan"
            ? "build"
            : (recent?.mode ?? "build"),
      planEnabled: false,
      modelSelection:
        recent?.modelSelection ??
        resolveDraftInitialModelSelection(view, null).selection ??
        undefined,
    },
    ...(recent?.modelSelection ? { recentModelSelection: recent.modelSelection } : {}),
  };
}

/** 首次导入由导航动作显式传参；复用历史或已有文字草稿不覆盖。 */
export function resolveImportedComposerConfig(
  result: {
    workspacePath: string;
    workspaceIdentity?: string;
    sessionId: string;
    reused: boolean;
  },
  clientNamespace = "desktop",
): ComposerInitialConfig | undefined {
  const { workspacePath, workspaceIdentity, sessionId, reused } = result;
  if (reused || readComposerDraft(workspacePath, workspaceIdentity, sessionId)) return undefined;
  const scope =
    readComposerWorkspaceScope(workspacePath, workspaceIdentity, clientNamespace) ??
    resolveComposerScope(null, workspaceIdentity, clientNamespace);
  const root = readComposerDraft(workspacePath, workspaceIdentity, DRAFT_SCOPE_ROOT, scope);
  return root?.mode
    ? {
        mode:
          root.mode === "yolo" &&
          clientNamespace === "desktop" &&
          !isRemoteWorkspaceIdentity(workspaceIdentity ?? "")
            ? readPiDefaultPermission()
            : root.mode,
        planEnabled: root.planEnabled ?? false,
        modelSelection: root.modelSelection,
      }
    : {};
}
