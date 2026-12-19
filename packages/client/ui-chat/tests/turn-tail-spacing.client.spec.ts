import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import styles from '../src/client/chat/ChatView.styles.ts'

const theme = readFileSync(new URL('../../ui-theme/src/styles/tailwind.css', import.meta.url), 'utf8').replace(/\s+/g, ' ')
const read = (name: string) => readFileSync(new URL(`../src/client/chat/${name}`, import.meta.url), 'utf8')

it('keeps the process header clear of empty seats and removes transitions when folding', () => {
  const process = styles.column.split(/\s+/).filter(token => token.includes('turn-process'))
  expect(process.some(token => token.endsWith('transition-none'))).toBe(true)
  expect(process.some(token => token.includes('conversation.chat.node') && token.includes('flow-gap:16px'))).toBe(true)
  expect(read('TurnTailNodeView.tsx')).toContain('gap-1')
  expect(styles.column).toContain('[margin-top:var(--dsh-chat-flow-gap,4px)]')
  expect(theme).toContain("@property --dsh-chat-flow-gap { syntax: '<length>'; inherits: false; initial-value: 4px; }")
})

it('reserves a slot at steering batch starts without replaying the move during a fold', () => {
  expect(styles.flowItem).toContain('[:is(.ling-chat-view-column,[data-slot="conversation.chat.flow"])>&:has(>[data-slot="conversation.chat.node"]>[data-chat-steering-batch="start"])]:[--dsh-chat-flow-gap:calc(44px_+_var(--dsh-content-font-delta,0px))]')
  expect(styles.running.split(/\s+/)).toEqual(expect.arrayContaining([
    '[&+[data-pending-steering]]:[--dsh-chat-flow-gap:0px]',
    'motion-safe:[:where(.ling-chat-view-column>[data-slot="conversation.chat.flow"]>.ling-chat-view-flow-item[data-chat-flow-kind="steering"])+&]:[animation:ling-running-enters-slot_140ms_cubic-bezier(0.2,0.8,0.2,1)]',
    'motion-safe:[.ling-chat-view-column[data-input-fold]_&]:[animation-duration:0s]',
  ]))
  expect(styles.running.match(/animation:/g)).toHaveLength(1)
  expect(theme).toContain('@keyframes ling-running-enters-slot { from { opacity: 0; translate: 0 calc(-44px - var(--dsh-content-font-delta, 0px));')
  expect(read('ChatGroupSeat.tsx')).not.toContain('--dsh-chat-flow-gap')
  for (const file of ['ChatGroupSeat.tsx', 'AssistantMarkdown.tsx']) {
    expect(read(file)).toContain('leading-[calc(24px+var(--dsh-content-font-delta,0px))]')
  }
})
