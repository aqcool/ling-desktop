/**
 * The turn rail measurement isolation contract.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const source = readFileSync(fileURLToPath(new URL('../src/client/chat/TurnNavigator.tsx', import.meta.url)), 'utf8')

describe('Turn rail measurement inputs', () => {
  it('stops the end inset at the rail, which never reads it', () => {
    expect(source).toContain('[--dsh-chat-end-inset:initial]')
  })

  it('keeps the composer and viewport heights flowing to the frame that measures the rail band', () => {
    expect(source).toContain('[--turn-rail-band:calc(var(--dsh-conversation-viewport-height,100dvh)-var(--dsh-composer-height,152px))]')
  })

  it('stops the heights and the band at the scroller, so the marks below it read none of them', () => {
    expect(source).toContain('[--dsh-composer-height:initial]')
    expect(source).toContain('[--dsh-conversation-viewport-height:initial]')
    expect(source).toContain('[--turn-rail-band:initial]')
    expect(source).toContain('max-h-[inherit]')
    expect(source.match(/var\(--turn-rail-band\)/g)).toHaveLength(2)
  })
})
