/**
 * @author: @dorianbaffier
 * @description: Lightbox Grid
 * @version: 1.0.0
 * @date: 2026-10-15
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import { measureMorph } from "./morph-popover.js";
import { type ComponentProps } from "react";
import { cn } from "@/components/lib/utils.js";

export const imageThumbnailTriggerClassName =
  "group/lightbox relative my-4 block w-fit max-w-1/2 cursor-zoom-in overflow-hidden rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

export const imageThumbnailClassName =
  "h-auto max-h-90 max-w-full rounded-xl border border-border bg-background object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out motion-safe:group-hover/lightbox:scale-[1.035]";

export default function LightboxGrid({
  children,
  className,
  grouped = true,
  ...props
}: ComponentProps<"div"> & { grouped?: boolean }) {
  return (
    <div
      data-kokonut-lightbox=""
      className={cn(
        grouped
          ? "my-4 grid grid-cols-1 gap-2 [&>[data-image-thumbnail-trigger]]:my-0 [&>[data-image-thumbnail-trigger]]:h-32 [&>[data-image-thumbnail-trigger]]:w-full [&>[data-image-thumbnail-trigger]]:max-w-none [&>[data-image-thumbnail-trigger]>img]:size-full [&>[data-image-thumbnail-trigger]>img]:max-h-none sm:grid-cols-2 md:flex md:flex-wrap md:[&>[data-image-thumbnail-trigger]]:h-44 md:[&>[data-image-thumbnail-trigger]]:w-auto md:[&>[data-image-thumbnail-trigger]]:shrink-0 md:[&>[data-image-thumbnail-trigger]>img]:h-44 md:[&>[data-image-thumbnail-trigger]>img]:w-auto md:[&>[data-image-thumbnail-trigger]>img]:max-w-none"
          : "contents",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export const lightboxButton =
  "rounded-full border border-border/80 bg-popover/95 text-foreground shadow-sm backdrop-blur-md hover:bg-surface-hover motion-safe:active:scale-95";

export function measureLightbox(panel: HTMLElement, trigger: HTMLElement) {
  const w = panel.offsetWidth,
    h = panel.offsetHeight;
  const bounds = panel.ownerDocument.documentElement;
  measureMorph(
    panel,
    trigger,
    new DOMRect((bounds.clientWidth - w) / 2, (bounds.clientHeight - h) / 2, w, h),
  );
}
