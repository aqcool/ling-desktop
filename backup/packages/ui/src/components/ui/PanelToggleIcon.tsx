import { cn } from "@/components/lib/utils.js";

export function PanelToggleIcon({
  expanded,
  side = "left",
  className,
}: {
  expanded: boolean;
  side?: "left" | "right";
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      className={cn("size-4", side === "right" && "-scale-x-100", className)}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
    >
      <rect x="2.25" y="2.75" width="11.5" height="10.5" rx="2" />
      <path
        d="M6.25 3v10"
        vectorEffect="non-scaling-stroke"
        className={cn(
          "origin-center transition-transform duration-200 ease-out motion-reduce:transition-none",
          expanded
            ? "motion-safe:group-hover/button:-translate-x-[0.5px]"
            : "-translate-x-[1.5px] scale-y-50 motion-safe:group-hover/button:-translate-x-px",
          // 右栏开关在两个标题栏间切换时会重新挂载，从切换前的形态开始过渡。
          side === "right" &&
            (expanded
              ? "starting:-translate-x-[1.5px] starting:scale-y-50"
              : "starting:translate-x-0 starting:scale-y-100"),
        )}
      />
    </svg>
  );
}
