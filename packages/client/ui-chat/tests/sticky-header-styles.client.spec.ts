/**
 * Compaction row unpinned layout check.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const compactionSource = readFileSync(fileURLToPath(new URL('../src/client/chat/CompactionItem.tsx', import.meta.url)), 'utf8')

describe('pinned collapsible headers', () => {
  it('leaves the compaction row unpinned: its checkpoint opens in the Sidebar, not below it', () => {
    expect(compactionSource).toContain('h-[calc(24px+var(--dsh-content-font-delta,0px))]')
    expect(compactionSource).not.toContain('sticky')
    expect(compactionSource).not.toMatch(/compactionBody|--dsh-compaction-header-height/)
  })
})
