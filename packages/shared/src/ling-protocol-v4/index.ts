// Ling Protocol v4 —— 数据模型草稿。
//
// 本包纪律：只放 schema 类型 + 纯函数
// （coalesce/conflation/apply），运行时（通道层缓冲、订阅注册表、调度）一律不进本包。
// 与旧 packages/shared/src/ling-protocol 并存。
export * from "./core.js";
export * from "../background-bash-output.js";
export * from "./rows.js";
export * from "./toolDisplay.js";

export * from "./snapshot.js";

// 界留下的痕迹：被拒实例计数、条目预算、步数读法；表满时的腾位；以及给旧消费者的裁剪。

// 工作区 transcript（files.* / git.* / world.run 的回放）。

export * from "./attachment-ref.js";
export * from "./attachment-faults.js";
export * from "./delta.js";
export * from "./coalesce.js";
export * from "./profiles.js";
export * from "./apply.js";
export * from "./transport.js";
export * from "./input-prediction/contract.js";
export * from "./session-data/index.js";
export * from "@ling/protocol";
export * from "./sessions-index.js";

export * from "./workspace-config.js";
export * from "./command.js";

export * from "./shared-context-ref.js";
export * from "./shared-context-import.js";
export * from "./input-intent.js";
export * from "./submission.js";
export * from "./fork.js";
export * from "./telemetry.js";
export * from "./context-composition/contract.js";
export * from "./controller.js";
export * from "./workspace-hook-review.js";
export * from "./cuaPermission.js";

export {
  executionOutputPreviewSchema,
  type ExecutionOutputPreview,
} from "../execution-output-preview.js";

export { bashOutputDisplaySchema } from "../bash-output-display.js";
export { modelSelectionSchema, type ModelSelection } from "../model-selection.js";

export * from "../local-ttft/contract.js";
export * from "./pluginInstall.js";
