/**
 * @author: @dorianbaffier
 * @description: Switch Button
 * @version: 2.0.0
 * @date: 2026-10-16
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import { useId } from "react";
import { Monitor } from "lucide-react";
import { SelectTrigger, SelectValue } from "../ui/select.js";
const RAY_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];
const RAYS = RAY_ANGLES.map((deg) => {
  const rad = (deg * Math.PI) / 180;
  const at = (r: number) => ({
    x: Number((12 + r * Math.cos(rad)).toFixed(2)),
    y: Number((12 + r * Math.sin(rad)).toFixed(2)),
  });
  return { deg, from: at(7.5), to: at(10) };
});

// 主题偏好由设置独占，保留三态选择器的方向键、焦点恢复和跟随系统选项。
export default function SwitchButton({
  mode,
  label,
}: {
  mode: "light" | "dark" | "system";
  label: string;
}) {
  const maskId = useId();
  const dark = mode === "dark";
  return (
    <SelectTrigger
      size="lg"
      data-kokonut-theme={mode}
      aria-label={label}
      className="w-[260px] max-w-full min-w-0 justify-between"
    >
      <span className="flex min-w-0 items-center gap-2">
        {mode === "system" ? (
          <Monitor className="size-4" aria-hidden="true" />
        ) : (
          <svg
            aria-hidden="true"
            className="size-4 shrink-0 overflow-visible"
            fill="none"
            viewBox="0 0 24 24"
          >
            <mask id={maskId}>
              <rect fill="white" height="32" width="32" x="-4" y="-4" />
              <circle
                className="motion-safe:transition-transform motion-safe:duration-300"
                style={{ transform: dark ? "none" : "translate(10px,-10px)" }}
                cx="17"
                cy="7"
                fill="black"
                r="7.5"
              />
            </mask>
            <g mask={`url(#${maskId})`}>
              <circle
                className="origin-center motion-safe:transition-transform motion-safe:duration-300"
                style={{ transform: dark ? "scale(1.8)" : "none" }}
                cx="12"
                cy="12"
                fill="currentColor"
                r="4.75"
              />
            </g>
            <g
              stroke="currentColor"
              strokeLinecap="round"
              strokeWidth="2"
              className="origin-center motion-safe:transition-[transform,opacity] motion-safe:duration-300"
              style={{
                opacity: dark ? 0 : 1,
                transform: dark ? "rotate(-45deg) scale(0.65)" : "none",
              }}
            >
              {RAYS.map(({ deg, from, to }) => (
                <line key={deg} x1={from.x} y1={from.y} x2={to.x} y2={to.y} />
              ))}
            </g>
          </svg>
        )}
        <SelectValue>{label}</SelectValue>
      </span>
    </SelectTrigger>
  );
}
