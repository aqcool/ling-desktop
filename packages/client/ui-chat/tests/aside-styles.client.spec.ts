/**
 * The Chat aside layer Tailwind utility contract.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const asideSource = readFileSync(fileURLToPath(new URL('../src/client/chat/ChatAside.tsx', import.meta.url)), 'utf8')
const chatViewSource = readFileSync(fileURLToPath(new URL('../src/client/chat/ChatView.tsx', import.meta.url)), 'utf8')

describe('Chat aside layer', () => {
  it('spans the frame at zero height and passes pointer events through', () => {
    expect(asideSource).toContain('pointer-events-none absolute top-0 right-0 left-0')
    expect(asideSource).toContain('h-0')
  })

  it('reaches across the Conversation body\'s end inset, so it spans the scrollport whatever room the body keeps free', () => {
    expect(asideSource).toContain('me-[calc(-1*var(--dsh-chat-end-inset,0px))]')
  })

  it('is the inline-size query container whose width the dock probe reads as 100cqw', () => {
    expect(asideSource).toContain('@container')
  })

  it('follows the Session panel entrance and exit itself, so the layer\'s end edge stays put while the inset changes', () => {
    expect(asideSource).toContain('has-[[data-session-panel-moving]]:[transition:margin-inline-end_160ms_cubic-bezier(0.4,0,0.2,1)]')
  })

  it('publishes the end gutter as the end inset plus half of what the transcript column leaves of the rest, never negative', () => {
    expect(asideSource).toContain(
      '[--dsh-chat-aside-gutter:calc(var(--dsh-chat-end-inset,0px)+max(0px,(100%-var(--dsh-chat-end-inset,0px)-var(--dsh-chat-content-width,100%))/2))]',
    )
    const gutter = (frame: number, content: number, inset: number): number => inset + Math.max(0, (frame - inset - content) / 2)
    expect([gutter(1576, 880, 0), gutter(600, 880, 0)]).toEqual([348, 0])
    expect(gutter(1153, 742, 2 * (348 - (1153 - 742) / 2))).toBe(348)
  })
})

describe('Chat View against the lengths the Conversation publishes for live layout', () => {
  it('resets the published heights and the end inset at the transcript frame, which reads none of them', () => {
    expect(chatViewSource).toContain('[--dsh-composer-height:initial]')
    expect(chatViewSource).toContain('[--dsh-conversation-viewport-height:initial]')
    expect(chatViewSource).toContain('[--dsh-chat-end-inset:initial]')
    expect(chatViewSource).toContain('[[data-conversation-scroll]_&]:bottom-[calc(var(--dsh-composer-height,152px)+16px)]')
  })

  it('reads the end inset the Conversation body publishes and derives none of its own', () => {
    expect(asideSource).not.toMatch(/--dsh-chat-end-inset(?:-resolved)?:/)
    expect(asideSource).toContain('me-[calc(-1*var(--dsh-chat-end-inset,0px))]')
  })
})
