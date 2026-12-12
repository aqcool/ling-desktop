import { z } from "zod";

/**
 * Ling agent 提供方的单一真源。
 *
 * 类型 LingProvider、运行时 schema lingProviderSchema 都从这里派生,
 * 避免各处内联 z.enum([...]) 副本随新增/删除 provider 漂移。
 * 本模块只依赖 zod(叶子),可被 validation / ling-protocol 等无环引用。
 */
export const LING_PROVIDERS = ["glm"] as const;

export const lingProviderSchema = z.enum(LING_PROVIDERS);

export type LingProvider = (typeof LING_PROVIDERS)[number];
