// Input: thin adapter over standard shadcn/ui Input with optional leading icon.

import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react'
import { Input as ShadcnInput } from '../../src/client/components/ui/input.tsx'
import { cn } from '../../src/client/lib/utils.ts'

/**
 * Render a standard shadcn/ui text input with an optional leading icon.
 * @param props.icon - optional leading icon node.
 * @param ref - the native input, cleared when it unmounts.
 * @returns wrapper span containing the native input; input attributes pass through.
 */
export const Input = forwardRef<HTMLInputElement, {
  icon?: ReactNode
  className?: string
} & InputHTMLAttributes<HTMLInputElement>>(function Input({ icon, className, ...rest }, ref) {
  if (icon == null) {
    return <ShadcnInput ref={ref} className={className} {...rest} />
  }
  return (
    <span className={cn('relative inline-flex w-full items-center', className)}>
      <span className="pointer-events-none absolute left-3 inline-flex size-4 items-center justify-center text-muted-foreground">
        {icon}
      </span>
      <ShadcnInput ref={ref} className="pl-9" {...rest} />
    </span>
  )
})
