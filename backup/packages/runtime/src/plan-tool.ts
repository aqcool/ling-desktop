import type { ToolDefinition } from "@earendil-works/pi-coding-agent";
import { z } from "zod";

const input = z.strictObject({
  plan: z
    .array(
      z.strictObject({
        step: z.string().trim().min(1),
        status: z.enum(["pending", "in_progress", "completed"]),
      }),
    )
    .min(1),
});

export function updatePlanTool(readOnly: boolean): ToolDefinition {
  return {
    name: "update_plan",
    label: "Update plan",
    description: readOnly
      ? "Propose the complete ordered plan for review. All steps must be pending."
      : "Track progress for multi-step tasks in the task monitor. Send the full ordered checklist at the start and after each step, with at most one step in_progress. Skip simple requests.",
    parameters: z.toJSONSchema(input, {
      target: "draft-7",
    }) as unknown as ToolDefinition["parameters"],
    executionMode: "sequential",
    async execute(_id, raw, signal) {
      signal?.throwIfAborted();
      const { plan } = input.parse(raw);
      if (readOnly && plan.some((item) => item.status !== "pending"))
        throw new Error("Plan mode can only propose pending steps.");
      if (plan.filter((item) => item.status === "in_progress").length > 1)
        throw new Error("Only one step may be in progress.");
      return { content: [{ type: "text", text: "Plan updated." }], details: {} };
    },
  };
}
