// Button: thin adapter over standard shadcn/ui Button preserving DSH's variant/size API.

import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Button as ShadcnButton } from '../../src/client/components/ui/button.tsx'

/** Visual variant, mapped onto standard shadcn/ui Button variants. */
export type ButtonVariant = 'primary' | 'ghost' | 'outline' | 'toolbar'

const VARIANT_MAP = {
  primary: 'default',
  ghost: 'ghost',
  outline: 'outline',
  toolbar: 'secondary',
} as const

type ButtonProps = {
  variant?: ButtonVariant
  size?: 'md' | 'sm'
  icon?: ReactNode
  className?: string | undefined
  children?: ReactNode
} & ButtonHTMLAttributes<HTMLButtonElement>

/**
 * Render a standard shadcn/ui button.
 * @param props.variant - visual family (default 'ghost').
 * @param props.size - 'md' (default) or 'sm'.
 * @param props.icon - optional leading icon node.
 * @param ref - native button for focus management and overlay anchors.
 * @returns the button element; native button attributes pass through.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({
  variant = 'ghost', size = 'md', icon, className, children, ...rest
}, ref) {
  return (
    <ShadcnButton
      ref={ref}
      type="button"
      variant={VARIANT_MAP[variant]}
      size={size === 'sm' ? 'sm' : 'default'}
      className={className}
      {...rest}
    >
      {icon != null && <span className="inline-flex size-4 shrink-0 items-center justify-center">{icon}</span>}
      {children}
    </ShadcnButton>
  )
})
