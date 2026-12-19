/**
 * UserText's font-size-axis adoption as CSS text. jsdom has no layout, so
 * this reads the declaration that keeps inline reference glyphs riding the
 * consumer's text size in both surfaces the projection serves (bubble and
 * queue preview).
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const source = readFileSync(fileURLToPath(new URL('../src/client/user-text.tsx', import.meta.url)), 'utf8')

describe('user-text font-size axis', () => {
  it('scales reference glyphs with the consumer font', () => {
    expect(source).toContain('w-[1em] h-[1em]')
  })

  it('sets slash chips in the code face at the consumer size', () => {
    expect(source).toContain('[font-family:var(--dsw-font-markdown-code-font-family)]')
  })
})
