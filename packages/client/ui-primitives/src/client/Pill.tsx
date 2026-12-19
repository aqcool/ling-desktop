import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Toggle } from './components/ui/toggle.tsx'
import { Badge } from './components/ui/badge.tsx'

/**
 * Render a pill chip. Interactive when onClick is supplied (renders a button);
 * otherwise a static span.
 * @param props.active - selected/active visual state.
 * @returns pill element.
 */
export function Pill({ active = false, className, children, onClick, ...rest }: {
  active?: boolean
  className?: string | undefined
  children?: ReactNode
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  if (!onClick) return <Badge variant={active ? 'default' : 'secondary'} className={className}>{children}</Badge>
  return <Toggle type="button" size="sm" pressed={active} className={className} onClick={onClick} {...rest}>{children}</Toggle>
}
