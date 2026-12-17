import { overlaySurface } from "@/components/kokonutui/morph-popover.js";
import * as React from "react";
import { HoverCard as HoverCardPrimitive } from "radix-ui";

import { cn } from "../lib/utils.js";

function HoverCard({ ...props }: React.ComponentProps<typeof HoverCardPrimitive.Root>) {
  return <HoverCardPrimitive.Root data-slot="hover-card" {...props} />;
}

function HoverCardTrigger({ ...props }: React.ComponentProps<typeof HoverCardPrimitive.Trigger>) {
  return <HoverCardPrimitive.Trigger data-slot="hover-card-trigger" {...props} />;
}

// 自定义锚点时 Portal 与内容必须共享 Root 的 scope，才能读取同一浮层的开关与定位上下文。
type HoverCardScopeProps = {
  __scopeHoverCard?: Parameters<ReturnType<typeof HoverCardPrimitive.createHoverCardScope>>[0];
};

function HoverCardContent({
  className,
  align = "center",
  sideOffset = 4,
  __scopeHoverCard,
  ...props
}: React.ComponentProps<typeof HoverCardPrimitive.Content> & HoverCardScopeProps) {
  return (
    <HoverCardPrimitive.Portal data-slot="hover-card-portal" {...{ __scopeHoverCard }}>
      <HoverCardPrimitive.Content
        {...{ __scopeHoverCard }}
        data-slot="hover-card-content"
        align={align}
        sideOffset={sideOffset}
        className={cn(
          overlaySurface,
          "z-50 w-72 origin-(--radix-hover-card-content-transform-origin) p-2.5 text-ui-base/relaxed text-popover-foreground outline-hidden data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2",
          className,
        )}
        {...props}
      />
    </HoverCardPrimitive.Portal>
  );
}

export { HoverCard, HoverCardTrigger, HoverCardContent };
