/** Conversation navigation spacing preserves the right-pane header alignment. */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const headerSource = readFileSync(new URL('../src/client/skeleton/ConversationHeader.tsx', import.meta.url), 'utf8')
const sessionSource = readFileSync(new URL('../src/client/skeleton/ConversationSession.tsx', import.meta.url), 'utf8')

describe('conversation header geometry', () => {
  it('reserves a single row with utilities pushed to the far edge', () => {
    expect(headerSource).toContain('min-h-12')
    expect(sessionSource).not.toContain('viewTabs')
    expect(sessionSource).toContain('ml-auto flex flex-none items-center gap-2 pl-2')
  })

  it('clips overflowing title actions and fades them inside the gap before the next control', () => {
    expect(sessionSource).toContain('overflow-clip')
    expect(sessionSource).toContain('[--title-cluster-fade:8px]')
    expect(sessionSource).toContain('mr-[calc(-1*var(--title-cluster-fade))]')
    expect(sessionSource).toContain('pr-[var(--title-cluster-fade)]')
    expect(sessionSource).toContain('[mask-image:linear-gradient(to_left,transparent_calc(0.3*var(--title-cluster-fade)),#000_var(--title-cluster-fade))]')
    expect(sessionSource).toContain('ml-2 -mr-4 flex flex-none items-center gap-2 empty:hidden')
  })
})
