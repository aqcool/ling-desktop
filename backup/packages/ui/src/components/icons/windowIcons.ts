import { createLucideIcon, type LucideIcon } from "lucide-react";
import type { KubaiIconComponent } from "kubai-icons-react";
import { createElement, forwardRef } from "react";
import { cn } from "@/components/lib/utils.js";

/**
 * Lucide 图标默认线宽的唯一来源。
 * App 的 Root 与分享页独立入口都通过 LucideProvider 注入这个值，
 * 避免两个入口各写一份导致同一组件的图标粗细不一致。
 */
export const DEFAULT_LUCIDE_STROKE_WIDTH = 1.5;

export function createWorkspaceIcon(Original: LucideIcon, Kubai: KubaiIconComponent): LucideIcon {
  const name = Original.displayName;
  const iconClass = name?.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
  const numberedIconClass = iconClass?.replace(/([a-z])(\d)/g, "$1-$2");
  const Icon: LucideIcon = forwardRef(function WorkspaceIcon(props, ref) {
    const { absoluteStrokeWidth, children, className, strokeWidth, ...svgProps } = props;
    // 自定义填充、描边和画布依赖原 SVG 几何，继续由原组件绘制。
    if (
      absoluteStrokeWidth ||
      children ||
      typeof strokeWidth === "string" ||
      svgProps.viewBox ||
      (svgProps.fill && svgProps.fill !== "none") ||
      (svgProps.stroke && svgProps.stroke !== "currentColor") ||
      /\bfill-/.test(className ?? "")
    ) {
      return createElement(Original, { ...props, ref });
    }

    const labelled = svgProps["aria-label"] || svgProps["aria-labelledby"] || svgProps.role;
    return createElement(Kubai, {
      stroke: "currentColor",
      ...svgProps,
      "aria-hidden": svgProps["aria-hidden"] ?? !labelled,
      ref,
      className: cn(
        "lucide",
        iconClass && `lucide-${iconClass}`,
        numberedIconClass !== iconClass && `lucide-${numberedIconClass}`,
        className,
      ),
      strokeWidth,
      trigger: "auto",
    });
  });
  Icon.displayName = name;
  return Icon;
}

// 用户提供的窗口图形使用 Lucide 渲染，去掉白底并继承主题前景色及全局线宽。
export const WindowMaximizeIcon = createLucideIcon("WindowMaximize", [
  [
    "path",
    {
      d: "M17.4444 5H6.55556C5.69645 5 5 5.69645 5 6.55556V17.4444C5 18.3036 5.69645 19 6.55556 19H17.4444C18.3036 19 19 18.3036 19 17.4444V6.55556C19 5.69645 18.3036 5 17.4444 5Z",
      key: "frame",
    },
  ],
]);

export const WindowRestoreIcon = createLucideIcon("WindowRestore", [
  ["path", { d: "M9 5H13C16.3137 5 19 7.68629 19 11V15", key: "back" }],
  ["rect", { x: "5", y: "9", width: "10", height: "10", rx: "2", key: "front" }],
]);
