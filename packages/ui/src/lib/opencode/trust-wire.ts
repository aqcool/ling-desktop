import { z } from 'zod';

export const OPENCODE_TRUST_ROUTE = '/api/opencode/trust';
const OPENCODE_TRUST_REQUIRED = 'opencode_trust_required';

const itemSchema = z.object({
  kind: z.enum(['plugin', 'package', 'mcp', 'lsp', 'formatter', 'shell', 'config', 'env', 'file', 'permission']),
  source: z.string(),
  name: z.string(),
  detail: z.string(),
});

export const assessmentSchema = z.object({
  directory: z.string(),
  trusted: z.boolean(),
  fingerprint: z.string().nullable(),
  items: z.array(itemSchema),
});

const refusalSchema = z.object({
  code: z.literal(OPENCODE_TRUST_REQUIRED),
  directory: z.string(),
  activation: z.boolean().default(false),
});

export type OpenCodeTrustItem = z.infer<typeof itemSchema>;
export type OpenCodeTrustAssessment = z.infer<typeof assessmentSchema>;

export const readOpenCodeTrustRefusal = async (
  response: Response
): Promise<{ directory: string; activation: boolean } | null> => {
  if (response.status !== 403) return null;
  try {
    const parsed = refusalSchema.safeParse(await response.clone().json());
    return parsed.success ? { directory: parsed.data.directory, activation: parsed.data.activation } : null;
  } catch {
    return null;
  }
};
