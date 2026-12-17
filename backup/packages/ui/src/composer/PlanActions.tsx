import type { PlanState } from "@ling/shared/ling-protocol-v4";
import { Button } from "@/components/ui/button.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";

export function PlanActions({
  plan,
  pending,
  onRevise,
  onExecute,
}: {
  plan: PlanState;
  pending: boolean;
  onRevise: (text: string) => void;
  onExecute: (text: string) => Promise<void>;
}) {
  const { intl } = useLingIntl();
  if (plan.items.every((item) => item.status === "completed")) return null;
  const resume = plan.items.some((item) => item.status !== "pending");
  function prompt(id: string) {
    const checklist = plan.items.map(
      (item) => `- [${item.status === "completed" ? "x" : " "}] ${item.content}`,
    );
    return [intl.formatMessage({ id }), ...checklist].join("\n");
  }

  return (
    <div
      className="mb-2 flex flex-wrap items-center justify-end gap-1.5 px-1"
      data-testid="plan-actions"
    >
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={pending}
        onClick={() => onRevise(prompt("chat.plan.revisePrompt"))}
      >
        {intl.formatMessage({ id: "chat.plan.revise" })}
      </Button>
      <Button
        type="button"
        disabled={pending}
        onClick={() => onExecute(prompt("chat.plan.executePrompt"))}
      >
        {intl.formatMessage({ id: resume ? "chat.plan.resume" : "chat.plan.execute" })}
      </Button>
    </div>
  );
}
