import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const widthControlsSource = readFileSync(fileURLToPath(new URL(
  '../src/client/skeleton/ConversationWidthControls.tsx',
  import.meta.url,
)), 'utf8')

describe('conversation width handle styles', () => {
  it('keeps the gutter hit target narrow', () => {
    for (const side of ['left', 'right']) {
      expect(widthControlsSource).toContain(`data-[side=${side}]:w-[min(10px,`)
    }
  })

  it('keeps the hover indicator compact', () => {
    expect(widthControlsSource).toContain('after:w-0.5')
    expect(widthControlsSource).toContain('var(--dsw-alias-scrollbar-bg-l1)')
    expect(widthControlsSource).not.toContain('var(--dsw-alias-scrollbar-hover-l1)')
    expect(widthControlsSource).toContain('var(--dsh-width-handle-pointer-y,50%)-36px')
    expect(widthControlsSource).toContain('var(--dsh-width-handle-pointer-y,50%)+36px')
  })

  it('keeps one stacking rank below the composer in every drag state', () => {
    expect(widthControlsSource).toContain('z-0')
    expect(widthControlsSource).not.toMatch(/data-\[[^\]]+\]:z-/)
  })
})
