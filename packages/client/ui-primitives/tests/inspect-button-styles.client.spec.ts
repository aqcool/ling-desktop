/**
 * InspectButton's hover-reveal rule as CSS text. CSS Modules resolve to
 * class-name maps in the component suite, so a missing reveal rule leaves the
 * pill invisible in every tool row while the component test still passes.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const source = readFileSync(fileURLToPath(new URL('../src/client/InspectButton.tsx', import.meta.url)), 'utf8')

describe('InspectButton styles', () => {
  it('hides the pill until a pointer reaches its row', () => {
    expect(source).toContain('opacity-0')
    expect(source).toContain('[@media(hover:hover)]:[[data-inspect-scope]:hover_&]:opacity-100')
  })

  it('keeps the pill visible for keyboard focus and touch-only devices', () => {
    expect(source).toContain('focus-visible:opacity-100')
    expect(source).toContain('[@media(hover:none)]:opacity-100')
  })

  it('keeps the capsule geometry and its solid hover fill', () => {
    expect(source).toContain('rounded-full')
    expect(source).toContain('[@media(hover:hover)]:hover:bg-[var(--dsw-alias-interactive-bg-hover-solid)]')
  })
})
