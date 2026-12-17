import { z } from "zod";
export const LING_PLUGIN_MENTION_LIMITS = {
  maxItems: 50,
  idMaxChars: 200,
  labelMaxChars: 120,
  descriptionMaxChars: 500,
  iconMaxChars: 100,
  insertTextMaxChars: 4000,
  queryMaxChars: 1000,
} as const;

export const lingPluginMentionItemSchema = z
  .object({
    id: z.string().min(1).max(LING_PLUGIN_MENTION_LIMITS.idMaxChars),
    label: z.string().min(1).max(LING_PLUGIN_MENTION_LIMITS.labelMaxChars),
    description: z.string().max(LING_PLUGIN_MENTION_LIMITS.descriptionMaxChars).optional(),
    icon: z.string().min(1).max(LING_PLUGIN_MENTION_LIMITS.iconMaxChars).optional(),
    // 选中后按原文插入提及块并随消息发给模型（extension-host.md §16.6）。
    insertText: z.string().min(1).max(LING_PLUGIN_MENTION_LIMITS.insertTextMaxChars),
  })
  .strict();
export type LingPluginMentionItem = z.infer<typeof lingPluginMentionItemSchema>;
export const lingPluginMentionItemsSchema = z
  .array(lingPluginMentionItemSchema)
  .max(LING_PLUGIN_MENTION_LIMITS.maxItems);
