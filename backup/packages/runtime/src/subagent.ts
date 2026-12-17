import type { ExtensionAPI, ExtensionFactory } from "@earendil-works/pi-coding-agent";
import { z } from "zod";
import type { DesktopDelegation, DelegatedResult } from "./contract.js";

const task = z.strictObject({ agent: z.string().trim().min(1), task: z.string().trim().min(1) });
const batch = z.array(task).min(1).max(8);
const request = z.union([task, z.strictObject({ tasks: batch }), z.strictObject({ chain: batch })]);
type ParametersSchema = Parameters<ExtensionAPI["registerTool"]>[0]["parameters"];

// 沿用 Pi 官方示例的单项、并行和链式调用。子会话交给桌面宿主创建，复用模型与会话所有权。
export function subagentExtension(
  agents: DesktopDelegation["agents"],
  current: () => DesktopDelegation,
): ExtensionFactory {
  return (pi) =>
    pi.registerTool({
      name: "subagent",
      label: "Subagent",
      description:
        "Delegate work to isolated Pi sessions. Use agent + task, parallel tasks, or a sequential chain with {previous}. Up to 8 tasks. Available agents:\n" +
        agents.map((a) => a.name + ": " + a.description).join("\n"),
      parameters: z.toJSONSchema(
        task.partial().extend({ tasks: batch.optional(), chain: batch.optional() }),
        { target: "draft-7" },
      ) as unknown as ParametersSchema,
      executionMode: "sequential",
      async execute(id, raw, signal, onUpdate) {
        const input = request.parse(raw);
        const sequential = "chain" in input;
        const items = sequential ? input.chain : "tasks" in input ? input.tasks : [input];
        const delegation = current();
        const jobs = items.map((item) => {
          const profile = delegation.agents.find((a) => a.name === item.agent);
          if (!profile) throw new Error("Unknown Pi subagent: " + item.agent);
          return { profile, task: item.task };
        });
        const results: DelegatedResult[] = [];
        let next = 0;
        const worker = async () => {
          while (next < jobs.length) {
            signal?.throwIfAborted();
            const index = next++;
            const job = jobs[index];
            const prompt = sequential
              ? job.task.replaceAll("{previous}", () => results[index - 1]?.result ?? "")
              : job.task;
            const result = await delegation.run(job.profile, prompt, id, signal, job.task);
            results[index] = result;
            onUpdate?.({
              content: [{ type: "text", text: result.agent + " · " + result.status }],
              details: { index, status: result.status },
            });
            if (sequential && result.status !== "completed") break;
          }
        };
        const workers = await Promise.allSettled(
          Array.from({ length: sequential ? 1 : Math.min(4, jobs.length) }, worker),
        );
        for (const outcome of workers) if (outcome.status === "rejected") throw outcome.reason;
        return { content: [{ type: "text", text: JSON.stringify(results) }], details: { results } };
      },
    });
}
