import { z } from "zod";
import { toToolJsonSchema } from "./json-schema.js";

export const LIST_MODELS_TOOL_NAME = "ListModels";

export const ListModelsInputSchema = z.object({}).strict();

export type ListModelsInput = z.infer<typeof ListModelsInputSchema>;

export const ListModelsInputJsonSchema = toToolJsonSchema(ListModelsInputSchema);

/** 目录里的一行。`id` 是可以**逐字**填进 `subagent_model` 的规范形。 */
export const ListModelsEntrySchema = z
  .object({
    /** 规范形 `providerId/modelId`（不含推理档位；要档位就自己接 `$level`）。 */
    id: z.string(),
    providerId: z.string(),
    modelId: z.string(),
    /** provider 的人类可读名；注册表没给就缺席。 */
    providerLabel: z.string().optional(),
    /** 合法的 `$level` 取值。没有档位的模型是空数组——读侧据此知道"接 `$` 是错的"。 */
    reasoningLevels: z.array(z.string()),
    /** 不接 `$level` 时会用上的档位；`reasoningLevels` 为空时缺席。 */
    defaultReasoningLevel: z.string().optional(),
    contextWindow: z.number().optional(),
    /** 不可选用的理由；可选用即缺席（而不是空字符串）。 */
    disabledReason: z.string().optional(),
  })
  .strict();

export type ListModelsEntry = z.infer<typeof ListModelsEntrySchema>;

export const ListModelsOutputSchema = z
  .object({
    /**
     * 会话此刻用的模型（规范形）。**只是坐标，不是推荐**：子代理省略 `subagent_model` 时跑的
     * 就是它，所以"把子代理设成这一个"等于什么都不做。目录里一条都对不上时缺席。
     */
    current: z.string().optional(),
    models: z.array(ListModelsEntrySchema),
  })
  .strict();

export type ListModelsOutput = z.infer<typeof ListModelsOutputSchema>;

export const ListModelsOutputJsonSchema = toToolJsonSchema(ListModelsOutputSchema);
