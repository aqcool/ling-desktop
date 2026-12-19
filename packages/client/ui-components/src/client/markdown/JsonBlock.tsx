// JsonBlock: collapsible JSON block (conversation side; independent from the RPC panel's PayloadJson to avoid cross-panel coupling).

import { Button as UiButton } from '../components/ui/button.tsx'
import { useMemo, useState } from 'react'

const MAX_CHARS = 20_000

export function JsonBlock({ label, payload, defaultOpen = false, truncatedLabel }: {
  label: string
  payload: unknown
  defaultOpen?: boolean
  /** Footer appended when the body exceeds the char cap, given the full length (this package is cordis-free, so copy arrives via props). */
  truncatedLabel: (total: number) => string
}) {
  const [open, setOpen] = useState(defaultOpen)
  const body = useMemo(() => {
    if (!open) return ''
    let s: string
    try {
      // lib typing hides stringify's undefined arm (undefined/function/symbol payloads).
      // oxlint-disable-next-line typescript/no-unnecessary-condition
      s = JSON.stringify(payload, null, 2) ?? String(payload)
    } catch {
      s = String(payload)
    }
    return s.length > MAX_CHARS ? `${s.slice(0, MAX_CHARS)}\n${truncatedLabel(s.length)}` : s
  }, [open, payload, truncatedLabel])
  const buttonHandlers = { onClick: () => { setOpen(v => !v) } }
  return (
    <div className="my-1">
      <UiButton variant="ghost" size="sm" type="button" className="leading-4.5" {...buttonHandlers}>
        {open ? '▾' : '▸'} {label}
      </UiButton>
      {open && <pre className="mt-1 mb-0 p-2 max-h-[200px] overflow-auto bg-muted border border-solid border-border rounded-lg [font-family:var(--font-mono)] text-xs leading-4 text-foreground">{body}</pre>}
    </div>
  )
}
