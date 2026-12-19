import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import styles from '../src/client/skeleton/ConversationRoot.styles.ts'

const read = (name: string) => readFileSync(new URL(`../src/client/skeleton/${name}`, import.meta.url), 'utf8')

it('keeps the docked seat at the floor on a single composited layer', () => {
  expect(styles.composerSeat.split(/\s+/)).toEqual(expect.arrayContaining([
    '[--dsh-composer-height:initial]',
    '[--dsh-conversation-viewport-height:initial]',
    '[--dsh-chat-end-inset:initial]',
    "[.ling-conversation-root-root[data-phase='active']_:where(:scope,*)_&]:sticky",
    "[.ling-conversation-root-root[data-phase='active']_:where(:scope,*)_&]:bottom-0",
    "[.ling-conversation-root-root[data-phase='active']_:where(:scope,*)_&]:mt-auto",
    "[.ling-conversation-root-root[data-phase='active']_:where(:scope,*)_&]:z-9",
    "[.ling-conversation-root-root[data-phase='active']_:where(:scope,*)_&]:[will-change:transform]",
    "[.ling-conversation-root-root[data-phase='active']_:where(:scope,*)_&]:[overflow-anchor:none]",
    "[.ling-conversation-root-embedded-body[data-content-phase='active']_:where(:scope,*)_&]:sticky",
    "[.ling-conversation-root-embedded-body[data-content-phase='active']_:where(:scope,*)_&]:bottom-0",
    "[.ling-conversation-root-embedded-body[data-content-phase='active']_:where(:scope,*)_&]:mt-auto",
    "[.ling-conversation-root-embedded-body[data-content-phase='active']_:where(:scope,*)_&]:z-9",
    "[.ling-conversation-root-embedded-body[data-content-phase='active']_:where(:scope,*)_&]:[will-change:transform]",
    "[.ling-conversation-root-embedded-body[data-content-phase='active']_:where(:scope,*)_&]:[overflow-anchor:none]",
    '[.ling-conversation-root-scroll-body:has([data-conversation-composer-overlay])>&]:bottom-0',
  ]))
  expect(new Set(styles.composerSeat.match(/:z-\d+/g))).toEqual(new Set([':z-9']))
})

it('keeps scrolling, anchoring and panel transitions on the scrollport', () => {
  expect(styles.scrollBody.split(/\s+/)).toEqual(expect.arrayContaining([
    '[&:has([data-session-panel-moving])]:[transition:padding-inline-end_160ms_cubic-bezier(0.4,0,0.2,1)]',
    "[&:has([data-conversation-overscroll='none'])]:overscroll-y-none",
    "[&:has([data-conversation-scroll-anchor='none'])]:[overflow-anchor:none]",
    '[&:has([data-conversation-composer-overlay])]:relative',
    '[&:has([data-conversation-composer-overlay])]:overflow-x-hidden',
    '[&:has([data-conversation-composer-overlay])]:overflow-y-auto',
    '[&:has([data-conversation-composer-overlay])]:[scrollbar-gutter:auto]',
  ]))
})

it('keeps the external dock hidden until a plugin contributes content', () => {
  for (const file of ['InputBar.tsx', 'TodoPanel.tsx', 'ContextMeter.tsx', 'ConversationRoot.styles.ts']) {
    expect(read(file)).not.toMatch(/var\(--dsh-(?:composer-height|conversation-viewport-height)/)
  }
  expect(read('InputBar.tsx')).toContain('has-[[data-slot-item]:not(:empty)]:flex')
  expect(read('InputBar.tsx')).toContain('has-[[data-composer-stat]]:flex')
  expect(read('ContextMeter.tsx')).toContain('data-composer-stat="context"')
})
