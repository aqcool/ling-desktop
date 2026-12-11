import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "../lib/utils.js";

const inputVariants = cva(
  "w-full min-w-0 border border-input-border bg-input text-foreground shadow-xs transition-[background-color,border-color,box-shadow] duration-150 motion-reduce:transition-none outline-none file:inline-flex file:border-0 file:bg-transparent file:font-medium file:text-foreground placeholder:text-foreground-subtlest hover:border-input-border-hover focus-visible:border-input-border-focused focus-visible:bg-input-focused focus-visible:ring-2 focus-visible:ring-input-border-focused/30 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
  {
    variants: {
      size: {
        xs: "h-5 rounded-sm px-2 py-0.5 text-ui-base file:h-4 file:text-ui-base",
        sm: "h-6 rounded-md px-2 py-0.5 text-ui-base/relaxed file:h-5 file:text-ui-base/relaxed",
        default:
          "h-7 rounded-lg px-2.5 py-0.5 text-ui-base md:text-ui-base/relaxed file:h-6 file:text-ui-base/relaxed",
        lg: "h-8 rounded-xl px-3 py-1.5 text-ui-base file:h-6 file:text-ui-base",
      },
    },
    defaultVariants: {
      size: "default",
    },
  },
);

type InputVariantProps = VariantProps<typeof inputVariants>;

interface InputProps extends Omit<React.ComponentProps<"input">, "size">, InputVariantProps {
  htmlSize?: number;
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, htmlSize, size = "default", type, ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      type={type}
      size={htmlSize}
      data-slot="input"
      className={cn(inputVariants({ size }), className)}
      {...props}
    />
  );
});

export { Input, inputVariants, type InputProps };

/** 用在已有边框的复合字段中，保留原生 selection、IME 与表单行为。 */
export function InlineInput({ className, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "min-w-0 bg-transparent text-foreground outline-none placeholder:text-foreground-subtlest disabled:cursor-not-allowed",
        className,
      )}
      {...props}
    />
  );
}

/** 数值仍由浏览器处理键盘、步长和无障碍，填充条跟随当前受控值。 */
export function RangeInput({
  className,
  style,
  min = 0,
  max = 100,
  value,
  ...props
}: Omit<React.ComponentProps<"input">, "type" | "value"> & { value: number }) {
  const span = Number(max) - Number(min);
  const percent = span > 0 ? Math.max(0, Math.min(1, (value - Number(min)) / span)) * 100 : 0;
  return (
    <input
      type="range"
      min={min}
      max={max}
      value={value}
      className={cn(
        "min-w-0 cursor-pointer appearance-none rounded-full accent-primary outline-none focus-visible:ring-2 focus-visible:ring-input-border-focused/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      style={{
        background: `linear-gradient(to right, var(--color-primary) ${percent}%, var(--color-border) ${percent}%)`,
        ...style,
      }}
      {...props}
    />
  );
}

export function ColorInput({ className, ...props }: Omit<React.ComponentProps<"input">, "type">) {
  return (
    <input
      type="color"
      className={cn(
        "h-6 min-w-0 cursor-pointer rounded-lg border border-input-border bg-input p-0.5 shadow-xs hover:border-input-border-hover focus-visible:outline-2 focus-visible:outline-input-border-focused disabled:cursor-not-allowed [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:rounded-md [&::-webkit-color-swatch]:border-0",
        className,
      )}
      {...props}
    />
  );
}
