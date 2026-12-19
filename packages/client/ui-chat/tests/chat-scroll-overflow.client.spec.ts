/** The transcript scroller never exposes horizontal scrollable overflow. */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const source = readFileSync(fileURLToPath(new URL('../src/client/chat/ChatView.tsx', import.meta.url)), 'utf8')

describe('Transcript scroll overflow', () => {
  it('clips the horizontal axis in both scrollport modes', () => {
    expect(source).toContain('overflow-x-clip overflow-y-auto')
    expect(source).toContain('[[data-conversation-scroll]_&]:overflow-x-clip')
  })
})
