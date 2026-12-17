import { z } from "zod";

export function isPiPackageEnabled(
  p:
    | string
    | {
        autoload?: boolean;
        extensions?: string[];
        prompts?: string[];
        themes?: string[];
        skills?: string[];
      },
) {
  return (
    typeof p === "string" ||
    p.autoload !== false ||
    !!(p.extensions?.length || p.skills?.length || p.prompts?.length || p.themes?.length)
  );
}

export const PI_HOOK_FILE = "desktop-hooks.json";
export const PI_HOOK_EVENTS = [
  "session_start",
  "input",
  "before_agent_start",
  "tool_call",
  "tool_result",
  "tool_execution_end",
  "agent_end",
  "session_shutdown",
] as const;

export const piHookSchema = z.object({
  id: z.string().min(1),
  event: z.enum(PI_HOOK_EVENTS),
  matcher: z.string().optional(),
  type: z.enum(["command", "process"]),
  command: z.string().trim().min(1),
  args: z.array(z.string()).optional(),
  async: z.boolean().optional(),
  shell: z.union([z.literal(true), z.string().min(1)]).optional(),
  statusMessage: z.string().optional(),
  timeout: z.number().int().positive().max(86400).optional(),
  enabled: z.boolean(),
  custom: z.record(z.string(), z.unknown()).optional(),
});
export type PiHook = z.infer<typeof piHookSchema>;
export const piHookFileSchema = z.looseObject({
  hooks: z
    .array(piHookSchema.strict())
    .refine(
      (rows) => new Set(rows.map((row) => row.id)).size === rows.length,
      "Duplicate Pi hook id",
    ),
});
