/**
 * @author: @kokonutui
 * @description: Helpful Rating
 * @version: 1.0.0
 * @date: 2026-11-08
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import { ThumbsDownIcon, ThumbsUpIcon } from "lucide-react";
import { MessageAction } from "../ai-elements/message.js";
import { cn } from "../lib/utils.js";

type Choice = "like" | "dislike";
interface Option {
  label: string;
  tooltip?: string;
  testId: string;
}
export default function HelpfulRating({
  value,
  onChange,
  positive,
  negative,
}: {
  value: Choice | null | undefined;
  onChange: (value: Choice) => void;
  positive: Option;
  negative: Option;
}) {
  return (["like", "dislike"] as const).map((choice) => {
    const { label, tooltip, testId } = choice === "like" ? positive : negative;
    const Icon = choice === "like" ? ThumbsUpIcon : ThumbsDownIcon;
    const active = value === choice;
    return (
      <MessageAction
        key={choice}
        aria-label={label}
        aria-pressed={active}
        label={label}
        tooltip={tooltip}
        data-testid={testId}
        onClick={() => onChange(choice)}
        className={cn(
          "rounded-full",
          active &&
            (choice === "like" ? "!bg-success/10 text-success" : "!bg-warning/10 text-warning"),
        )}
      >
        <span
          className={cn(
            "relative inline-flex",
            active && "motion-safe:animate-in motion-safe:zoom-in-75 motion-safe:duration-200",
          )}
        >
          <Icon className="size-3.5" />
        </span>
      </MessageAction>
    );
  });
}
