/**
 * @author: @kokonutui
 * @description: Command Palette with ⌘K, nested pages, fuzzy matching and in-row action progress
 * @version: 2.0.0
 * @date: 2026-10-14
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import type * as React from "react";
import { Command as CommandPrimitive } from "cmdk";
import { SearchIcon, CheckIcon } from "lucide-react";
import { InputGroup, InputGroupAddon } from "../ui/input-group.js";
import { cn } from "../lib/utils.js";

export const actionRow =
  "relative flex w-full min-w-0 cursor-default items-center gap-2.5 rounded-lg px-2.5 text-left text-ui-base text-foreground-subtle outline-hidden select-none hover:bg-foreground/5 data-[selected=true]:bg-foreground/[0.065] data-[selected=true]:text-foreground data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50";

export default function ActionSearchBar({
  className,
  loop = false,
  ...props
}: React.ComponentProps<typeof CommandPrimitive>) {
  return (
    <CommandPrimitive
      data-slot="command"
      loop={loop}
      className={cn(
        "@container/palette flex size-full min-w-0 flex-col overflow-hidden rounded-xl bg-popover p-1 text-popover-foreground",
        className,
      )}
      {...props}
    />
  );
}

// 已有过滤和键盘控制器的搜索栏只复用输入框，不注册第二个 cmdk 实例。
export function SearchField({ className, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "min-w-0 flex-1 bg-transparent text-ui-base text-foreground outline-none placeholder:text-foreground-subtlest disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export function CommandInput({
  className,
  inputGroupClassName,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Input> & {
  inputGroupClassName?: string;
}) {
  return (
    <div data-slot="command-input-wrapper" className="border-b border-border p-1.5">
      <InputGroup
        className={cn(
          "h-8 gap-2 rounded-lg border-transparent bg-foreground/[0.035] focus-within:border-input-border-focused focus-within:bg-input",
          inputGroupClassName,
        )}
      >
        <CommandPrimitive.Input
          data-slot="command-input"
          className={cn(
            "min-w-0 flex-1 bg-transparent text-ui-base/relaxed text-foreground outline-hidden placeholder:text-foreground-subtlest disabled:cursor-not-allowed disabled:opacity-50",
            className,
          )}
          {...props}
        />
        <InputGroupAddon>
          <SearchIcon aria-hidden="true" className="size-4 shrink-0 text-foreground-subtle" />
        </InputGroupAddon>
      </InputGroup>
    </div>
  );
}

export function CommandItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Item>) {
  return (
    <CommandPrimitive.Item
      data-slot="command-item"
      className={cn(
        // cmdk 键盘上下键只会切换 data-selected，之前没有同步背景色，
        // 导致键盘选中态和鼠标 hover 态看起来不是同一个状态。这里让两者共用 menu-hover。
        actionRow,
        "group/command-item min-h-7 py-1.5 text-ui-base/relaxed [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-3.5 data-selected:*:[svg]:text-foreground",
        className,
      )}
      {...props}
    >
      {children}
      <CheckIcon className="size-4 ml-auto !text-foreground-subtle hidden group-has-data-[slot=command-shortcut]/command-item:hidden group-data-[checked=true]/command-item:inline-block" />
    </CommandPrimitive.Item>
  );
}
