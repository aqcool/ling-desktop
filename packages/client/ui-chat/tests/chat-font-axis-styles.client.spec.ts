/**
 * The chat flow's font-size-axis adoption in Tailwind classes and minimal CSS.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import styles from '../src/client/chat/ChatView.styles.ts'

const read = (name: string): string =>
  readFileSync(fileURLToPath(new URL(`../src/client/chat/${name}`, import.meta.url)), 'utf8')

describe('chat flow font-size axis', () => {
  it('compaction rows follow the axis like the disclosure rows they mirror', () => {
    const source = read('CompactionItem.tsx')
    expect(source).toContain('text-[length:var(--dsh-content-font-size-secondary,13px)]')
    expect(source).toContain('leading-[calc(24px+var(--dsh-content-font-delta,0px))]')
    expect(source).toContain('[&_svg]:size-[calc(14px+var(--dsh-content-font-delta,0px))]')
  })

  it('the inherited-history caption glyph scales with its label', () => {
    const source = read('MessageItem.tsx')
    expect(source).toContain('size-[calc(14px+var(--dsh-content-font-delta,0px))]')
  })

  it('keeps empty outer Seats in flow without adding height or sibling gaps', () => {
    const empty = '[&:is(:empty,:has(>[data-slot="conversation.chat.node"]:empty))]'
    expect(styles.flowItem).toContain(`${empty}:h-0`)
    expect(styles.flowItem).not.toContain(`${empty}:hidden`)
    const excluded = ':not(.ling-chat-view-flow-item:is(:empty,:has(>[data-slot="conversation.chat.node"]:empty)))'
    expect(styles.column).toContain(`:not(.ling-chat-view-text-interaction)${excluded}`)
    expect(styles.column).toContain(`~:not([hidden]):not(.ling-chat-view-text-interaction)${excluded}`)
  })

  it('the interrupted-turn tag stays fixed like the dense token variants', () => {
    const source = read('AssistantMarkdown.tsx')
    expect(source).toContain('text-[11px] leading-[18px]')
  })
})
