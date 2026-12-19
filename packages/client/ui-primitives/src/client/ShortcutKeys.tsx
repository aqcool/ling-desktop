import { Kbd, KbdGroup } from './components/ui/kbd.tsx'

/** Shared shortcut keycaps; callers supply the effective platform presentation. */

/**
 * Render one command's keycaps without owning binding defaults or localized copy.
 * @param props - effective key labels, presentation variant and optional interaction styling.
 * @returns unboxed keys by default, or tooltip keycaps with plus-separated combinations grouped together.
 */
export function ShortcutKeys({ keys, className }: { keys: readonly string[]; variant?: 'plain' | 'tooltip'; className?: string | undefined }) {
  return (
    <KbdGroup className={className}>
      {keys.map((key, index) => <Kbd key={index}>{key}</Kbd>)}
    </KbdGroup>
  )
}
