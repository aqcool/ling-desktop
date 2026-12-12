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
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip.js";

const modes = ["system", "zai-light", "zai-dark"] as const;
type Mode = (typeof modes)[number];

function Preview({ dark, split }: { dark: boolean; split: boolean }) {
  const border = dark ? "#444" : "#dedede";
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 80 60"
      className="absolute inset-0 size-full"
      style={{ clipPath: split ? (dark ? "inset(0 0 0 50%)" : "inset(0 50% 0 0)") : undefined }}
    >
      <rect width="80" height="60" fill={dark ? "#252525" : "#f2f2f2"} />
      <rect
        x="7.5"
        y="7.5"
        width="65"
        height="45"
        rx="4.5"
        fill={dark ? "#0d0d0d" : "#fff"}
        stroke={border}
        className="drop-shadow-sm"
      />
      <path d="M20 8H12Q8 8 8 12V48Q8 52 12 52H20Z" fill={dark ? "#3d3d3d" : "#f7f7f7"} />
      <path d="M20 8V52" stroke={border} strokeWidth=".5" />
      <path
        d="M11 14Q11 12 13 12H17M13 12L12 17M15.5 12V16Q15.5 18 17 16"
        stroke="#999"
        fill="none"
        strokeLinecap="round"
      />
      <g strokeWidth="2" strokeLinecap="round">
        <path d="M24 19H52M24 23H40M24 27H58" stroke={dark ? "#565656" : "#e5e5e5"} />
        <path d="M45 13H67M29 33H67M45 37H67" stroke="#006bd6" />
      </g>
      <rect
        x="23.5"
        y="41.5"
        width="45"
        height="7"
        rx="3.5"
        stroke={border}
        strokeWidth=".5"
        fill="none"
      />
      <circle cx="65" cy="45" r="2" fill="#006bd6" />
    </svg>
  );
}

export default function SwitchButton({
  mode,
  label,
  labels,
  onChange,
}: {
  mode: Mode;
  label: string;
  labels: Record<Mode, string>;
  onChange: (mode: Mode) => void;
}) {
  const name = useId();
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="grid w-full max-w-[272px] grid-cols-3 gap-4"
    >
      {modes.map((value) => {
        const title = labels[value];
        return (
          <div key={value} className="relative aspect-[4/3]">
            <Tooltip>
              <TooltipTrigger asChild>
                <input
                  type="radio"
                  name={name}
                  value={value}
                  aria-label={title}
                  checked={mode === value}
                  onChange={() => onChange(value)}
                  className="peer absolute inset-0 z-10 size-full cursor-pointer opacity-0"
                />
              </TooltipTrigger>
              <TooltipContent
                sideOffset={4}
                className="rounded-full border-0 bg-neutral-950 text-white"
              >
                {title}
              </TooltipContent>
            </Tooltip>
            <span className="absolute inset-0 overflow-hidden rounded-[10px] after:absolute after:inset-0 after:rounded-[inherit] after:border-2 after:border-black/5 peer-[:hover:not(:checked)]:after:border-black/15 peer-checked:after:border-[#006bd6] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring">
              {value !== "zai-dark" && <Preview dark={false} split={value === "system"} />}
              {value !== "zai-light" && <Preview dark split={value === "system"} />}
            </span>
          </div>
        );
      })}
    </div>
  );
}
