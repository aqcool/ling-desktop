/** Inline exit status for a settled command. */
import { Tag } from '@deepseek-ai/dsh-client-ui-primitives/client'

/**
 * Render a neutral capsule with a failure dot and a localized exit status.
 * @param props - localized exit code or terminating signal label.
 * @returns the exit status capsule.
 */
export function ExitCodeBadge({ label }: { label: string }) {
  return (
    <Tag tone="neutral" className="ml-2 flex-none gap-[5px]">
      <span className="size-1 flex-none rounded-full  bg-destructive" aria-hidden />
      {label}
    </Tag>
  )
}
