import { Button } from './components/ui/button.tsx'
import { Collapsible, CollapsibleTrigger } from './components/ui/collapsible.tsx'
interface FoldToggleProps {
  className: string | undefined
  expanded: boolean
  hidden: number
  labels: {
    collapseAria: string
    expandAria: (hidden: number) => string
    collapse: string
    expand: (hidden: number) => string
  }
  onToggle: () => void
}

/**
 * Render the shared head-tail fold control with caller-owned localized copy.
 * @param props - Fold state, localized labels, and toggle callback.
 * @returns The accessible expand or collapse button.
 */
export function FoldToggle({
  className, expanded, hidden, labels, onToggle,
}: FoldToggleProps) {
  return (
    <Collapsible open={expanded} onOpenChange={onToggle} className="contents">
      <CollapsibleTrigger asChild>
        <Button type="button" variant="ghost" size="sm" className={className}
          aria-label={expanded ? labels.collapseAria : labels.expandAria(hidden)}>
          {expanded ? labels.collapse : labels.expand(hidden)}
        </Button>
      </CollapsibleTrigger>
    </Collapsible>
  )
}
