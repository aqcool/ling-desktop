/** @license MIT · Kokonut UI · https://kokonutui.com */

import type { CSSProperties, ComponentProps } from "react";
import { cn } from "../lib/utils.js";

const ringMask = (stops: string) => `radial-gradient(circle at 50% 50%, ${stops})`;

// Rings are tinted with `currentColor`, so one set covers light and dark mode
// and the loader can be recoloured with any `text-*` class.
const RINGS: { id: string; style: CSSProperties }[] = [
  {
    id: "outer",
    style: {
      background:
        "conic-gradient(from 0deg, transparent 0deg, currentColor 90deg, transparent 180deg)",
      mask: ringMask("transparent 35%, black 37%, black 39%, transparent 41%"),
      WebkitMask: ringMask("transparent 35%, black 37%, black 39%, transparent 41%"),
      opacity: 0.8,
    },
  },
  {
    id: "primary",
    style: {
      background:
        "conic-gradient(from 0deg, transparent 0deg, currentColor 120deg, color-mix(in srgb, currentColor 50%, transparent) 240deg, transparent 360deg)",
      mask: ringMask("transparent 42%, black 44%, black 48%, transparent 50%"),
      WebkitMask: ringMask("transparent 42%, black 44%, black 48%, transparent 50%"),
      opacity: 0.9,
    },
  },
  {
    id: "counter",
    style: {
      background:
        "conic-gradient(from 180deg, transparent 0deg, color-mix(in srgb, currentColor 60%, transparent) 45deg, transparent 90deg)",
      mask: ringMask("transparent 52%, black 54%, black 56%, transparent 58%"),
      WebkitMask: ringMask("transparent 52%, black 54%, black 56%, transparent 58%"),
      opacity: 0.35,
    },
  },
  {
    id: "accent",
    style: {
      background:
        "conic-gradient(from 270deg, transparent 0deg, color-mix(in srgb, currentColor 40%, transparent) 20deg, transparent 40deg)",
      mask: ringMask("transparent 61%, black 62%, black 63%, transparent 64%"),
      WebkitMask: ringMask("transparent 61%, black 62%, black 63%, transparent 64%"),
      opacity: 0.5,
    },
  },
];

export default function Loader({
  className,
  spinning = true,
  ...props
}: ComponentProps<"span"> & { spinning?: boolean }) {
  return (
    <span
      data-kokonut-loader=""
      className={cn(
        "relative inline-block size-4 shrink-0 align-middle",
        spinning && "motion-safe:animate-spin",
        className,
      )}
      {...props}
    >
      {RINGS.map((ring) => (
        <span
          aria-hidden="true"
          className="absolute inset-0 rounded-full"
          key={ring.id}
          style={ring.style}
        />
      ))}
    </span>
  );
}
